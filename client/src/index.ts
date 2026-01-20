import { EventEmitter } from 'events';
import { ChildProcess, spawn } from 'child_process';
import { randomUUID } from 'crypto';
import * as net from 'net';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { Worker } from 'worker_threads';
import * as proto from './proto/generated';
import { REQUEST_TIMEOUT, MESSAGE_LENGTH_BYTES } from './constants';
import { MediaProcessor } from './MediaProcessor';
import {
    RoomAPI,
    SessionAPI,
    RecordingAPI,
    TranscriptionAPI,
    RTMPAPI,
    HLSAPI,
    WHIPAPI,
    WHEPAPI,
    TelephoneAPI,
    AIAgentAPI
} from './api';
import {
    CreateRoomOptions,
    RecordingConfig,
    RTMPOutput,
    LivestreamConfig,
    HLSConfig,
    TelephoneCallConfig,
    AIAgentConfig
} from './types';

const SERVER_START_TIMEOUT = 15000;

interface JoinConfig {
    meetingId: string;
    token: string;
    name: string;
    micEnabled?: boolean;
    webcamEnabled?: boolean;
}

interface PendingRequest {
    resolve: (value: any) => void;
    reject: (error: Error) => void;
}

class VideoSDK extends EventEmitter {
    private socketPath: string;
    private sessionId: string;
    private controlSocket: net.Socket | null = null;
    private controlBuffer: Buffer = Buffer.alloc(0);
    private audioWorker: Worker | null = null;
    private videoWorker: Worker | null = null;
    private pythonProcess: ChildProcess | null = null;
    private requestId: number = 0;
    private pending: Map<string, PendingRequest> = new Map();

    public media: MediaProcessor;

    constructor() {
        super();
        this.sessionId = randomUUID().substring(0, 8);
        const envSocketPath = process.env.VIDEOSDK_SOCKET_PATH;
        if (envSocketPath) {
            if (envSocketPath.endsWith('.sock')) {
                this.socketPath = envSocketPath;
            } else {
                if (!fs.existsSync(envSocketPath)) fs.mkdirSync(envSocketPath, { recursive: true });
                this.socketPath = path.join(envSocketPath, `${this.sessionId}.sock`);
            }
        } else {
            const socketDir = path.join(os.tmpdir(), 'videosdk');
            if (!fs.existsSync(socketDir)) fs.mkdirSync(socketDir, { recursive: true });
            this.socketPath = path.join(socketDir, `${this.sessionId}.sock`);
        }
        this.media = new MediaProcessor(this.socketPath, this.sessionId);
    }

    async init(): Promise<void> {
        try {
            await this.startPythonServer();
            await this.connectControlPipe();
            await this.media.initialize();
        } catch (error: any) {
            this.disconnect();
            throw new Error(`SDK Initialization failed: ${error.message}`);
        }
    }

    private async startPythonServer(): Promise<void> {
        return new Promise((resolve, reject) => {
            const serverPath = path.join(__dirname, '..', '..', 'server', 'main.py');
            const venvPython = path.join(__dirname, '..', '..', 'server', 'venv', 'bin', 'python');

            if (!fs.existsSync(serverPath)) return reject(new Error(`Server script not found at ${serverPath}`));

            const pythonExecutable = fs.existsSync(venvPython) ? venvPython : (process.env.VIDEOSDK_PYTHON_EXECUTABLE || 'python3');

            console.log(`[VideoSDK] Spawning python server with: ${pythonExecutable}`);

            this.pythonProcess = spawn(pythonExecutable, ['-u', serverPath], {
                env: { ...process.env, VIDEOSDK_SOCKET_PATH: this.socketPath },
                stdio: ['pipe', 'pipe', 'pipe']
            });

            this.pythonProcess.stdout?.on('data', (data) => {
                this.emit('server-log', data.toString());
            });

            this.pythonProcess.stderr?.on('data', (data) => {
                this.emit('server-error', data.toString());
            });

            const timeout = setTimeout(() => {
                this.cleanupProcess();
                reject(new Error(`Server failed to start`));
            }, SERVER_START_TIMEOUT);

            const checkSocket = setInterval(() => {
                if (fs.existsSync(this.socketPath)) {
                    clearInterval(checkSocket);
                    clearTimeout(timeout);
                    resolve();
                }
            }, 200);

            this.pythonProcess.on('error', (err) => {
                console.error('[VideoSDK] Failed to spawn python process:', err);
                clearInterval(checkSocket);
                clearTimeout(timeout);
                reject(err);
            });

            this.pythonProcess.on('exit', (code, signal) => {
                 if (code !== 0 && code !== null) {
                     const error = new Error(`Python server exited unexpectedly with code ${code} and signal ${signal}`);
                     console.error(error.message);
                     this.emit('error', error);
                 } else {
                     console.log(`[VideoSDK] Python server exited cleanly (code: ${code}, signal: ${signal})`);
                 }

                 // If we are still waiting for connection (timeout active), fail the promise
                 clearInterval(checkSocket);
                 clearTimeout(timeout);
                 // If we haven't resolved yet, this rejection will count.
                 reject(new Error('Python server exited before connection'));

                 this.cleanupProcess();
            });
        });
    }

    private async connectControlPipe(): Promise<void> {
        return new Promise((resolve, reject) => {
            const connectionTimeout = setTimeout(() => {
                if (this.controlSocket) this.controlSocket.destroy();
                reject(new Error('Socket connection timeout'));
            }, 5000);
            this.controlSocket = net.createConnection(this.socketPath, () => {
                clearTimeout(connectionTimeout);
                this.controlSocket!.setNoDelay(true);
                const handshake = this.createHandshakeBuffer(this.sessionId, 0);
                this.sendControlMessage(handshake, proto.videosdk.MessageType.PIPE_HANDSHAKE);
                this.initMediaWorkers();
                this.emit('connected');
                resolve();
            });
            this.controlSocket.on('error', (err) => {
                clearTimeout(connectionTimeout);
                reject(err);
            });
            this.controlSocket.on('data', (data) => this.handleControlData(data));
            this.controlSocket.on('close', () => this.handleDisconnect());
        });
    }

    private initMediaWorkers(): void {
        console.log(`[VideoSDK] initMediaWorkers called - creating workers for socket: ${this.socketPath}`);
        
        const audioWorkerPath = path.join(__dirname, 'audio-worker.js');
        this.audioWorker = new Worker(audioWorkerPath, {
            workerData: { socketPath: this.socketPath, sessionId: this.sessionId }
        });
        this.audioWorker.on('message', (msg) => {
            console.log(`[VideoSDK] Audio worker message: ${msg.type}`);
            if (msg.type === 'connected') this.emit('audio-pipe-connected');
        });
        this.audioWorker.postMessage({ type: 'connect' });
        console.log('[VideoSDK] Audio worker created and connect message sent');

        const videoWorkerPath = path.join(__dirname, 'video-worker.js');
        this.videoWorker = new Worker(videoWorkerPath, {
            workerData: { socketPath: this.socketPath, sessionId: this.sessionId }
        });
        this.videoWorker.on('message', (msg) => {
            console.log(`[VideoSDK] Video worker message: ${msg.type}`);
            if (msg.type === 'connected') this.emit('video-pipe-connected');
        });
        this.videoWorker.postMessage({ type: 'connect' });
        console.log('[VideoSDK] Video worker created and connect message sent');
    }

    private handleControlData(data: Buffer): void {
        this.controlBuffer = Buffer.concat([this.controlBuffer, data]);
        while (this.controlBuffer.length >= MESSAGE_LENGTH_BYTES) {
            const messageLength = this.controlBuffer.readUInt32BE(0);
            const totalBytesNeeded = MESSAGE_LENGTH_BYTES + messageLength;
            if (this.controlBuffer.length >= totalBytesNeeded) {
                const messageType = this.controlBuffer[MESSAGE_LENGTH_BYTES];
                const messageData = this.controlBuffer.subarray(MESSAGE_LENGTH_BYTES + 1, totalBytesNeeded);
                this.controlBuffer = this.controlBuffer.subarray(totalBytesNeeded);
                this.routeMessage(messageType, messageData);
            } else break;
        }
    }

    private routeMessage(type: number, data: Buffer): void {
        const MessageType = proto.videosdk.MessageType;
        try {
            switch (type) {
                case MessageType.MEETING_METHOD_RESPONSE:
                    this.handleMethodResponse(proto.videosdk.MeetingMethodResponse.decode(data));
                    break;
                case MessageType.PARTICIPANT_METHOD_RESPONSE:
                    this.handleMethodResponse(proto.videosdk.ParticipantMethodResponse.decode(data));
                    break;
                case MessageType.MEETING_EVENT:
                    const meetingEvent = proto.videosdk.MeetingEvent.decode(data);
                    this.handleEvent(meetingEvent);
                    break;
                case MessageType.PARTICIPANT_EVENT:
                    const participantEvent = proto.videosdk.ParticipantEvent.decode(data);
                    this.handleEvent(participantEvent);
                    break;
                case MessageType.VIDEO_FRAME:
                    this.handleVideoFrame(proto.videosdk.VideoFrame.decode(data));
                    break;
                case MessageType.AUDIO_FRAME:
                    this.handleAudioFrame(proto.videosdk.AudioFrame.decode(data));
                    break;
            }
        } catch (error: any) {
            this.emit('error', error);
        }
    }

    private handleVideoFrame(frame: proto.videosdk.IVideoFrame): void {
        if (frame.data && frame.data.length > 0) this.emit('video-frame', frame);
    }

    private handleAudioFrame(frame: proto.videosdk.IAudioFrame): void {
        if (frame.data && frame.data.length > 0) this.emit('audio-frame', frame);
    }

    private handleMethodResponse(response: any): void {
        const requestId = response.requestId;
        if (!requestId || !this.pending.has(requestId)) return;
        const { resolve, reject } = this.pending.get(requestId)!;
        this.pending.delete(requestId);
        response.success ? resolve(response) : reject(new Error(response.error));
    }

    private handleEvent(event: any): void {
        if (event.event) this.emit(event.event.replace(/_/g, '-'), event);
    }

    private handleDisconnect(): void {
        this.emit('disconnected');
        this.clearPendingRequests();
    }

    private clearPendingRequests(): void {
        for (const [, { reject }] of this.pending) reject(new Error('Disconnected'));
        this.pending.clear();
    }

    private sendControlMessage(data: Uint8Array, type: number): void {
        if (!this.controlSocket || this.controlSocket.destroyed) return;
        const header = Buffer.alloc(MESSAGE_LENGTH_BYTES + 1);
        header.writeUInt32BE(data.length + 1, 0);
        header.writeUInt8(type, MESSAGE_LENGTH_BYTES);
        this.controlSocket.write(header);
        this.controlSocket.write(Buffer.from(data));
    }

    private async callMethod(method: string, MessageClass: any, messageType: number, additionalData: Record<string, any> = {}): Promise<any> {
        return new Promise((resolve, reject) => {
            const requestId = `${++this.requestId}`;
            const message = MessageClass.create({ method, requestId, ...additionalData });
            const timeout = setTimeout(() => {
                this.pending.delete(requestId);
                reject(new Error(`Timeout: ${method}`));
            }, REQUEST_TIMEOUT);
            this.pending.set(requestId, {
                resolve: (response) => { clearTimeout(timeout); resolve(response); },
                reject: (error) => { clearTimeout(timeout); reject(error); }
            });
            this.sendControlMessage(MessageClass.encode(message).finish(), messageType);
        });
    }

    async join(config: JoinConfig): Promise<any> {
        return this.callMethod('join', proto.videosdk.MeetingMethod, proto.videosdk.MessageType.MEETING_METHOD, {
            join: proto.videosdk.JoinRequest.create({
                meetingId: config.meetingId, token: config.token, name: config.name,
                micEnabled: config.micEnabled ?? true, webcamEnabled: config.webcamEnabled ?? true
            })
        });
    }

    async leave(): Promise<any> {
        return this.callMethod('leave', proto.videosdk.MeetingMethod, proto.videosdk.MessageType.MEETING_METHOD);
    }

    async enableMic(): Promise<any> {
        return this.callMethod('enable_mic', proto.videosdk.MeetingMethod, proto.videosdk.MessageType.MEETING_METHOD);
    }

    async disableMic(): Promise<any> {
        return this.callMethod('disable_mic', proto.videosdk.MeetingMethod, proto.videosdk.MessageType.MEETING_METHOD);
    }

    async enableWebcam(): Promise<any> {
        return this.callMethod('enable_webcam', proto.videosdk.MeetingMethod, proto.videosdk.MessageType.MEETING_METHOD);
    }

    async disableWebcam(): Promise<any> {
        return this.callMethod('disable_webcam', proto.videosdk.MeetingMethod, proto.videosdk.MessageType.MEETING_METHOD);
    }

    sendVideoFrame(data: Uint8Array, width: number, height: number): void {
        console.log(`[VideoSDK] sendVideoFrame called: ${data.length} bytes, ${width}x${height}`);
        if (!this.videoWorker) {
            console.log('[VideoSDK] Video worker not available');
            return;
        }
        const frame = proto.videosdk.VideoFrame.create({ data, width, height, timestamp: Date.now() });
        try {
            const encoded = Buffer.from(proto.videosdk.VideoFrame.encode(frame).finish());
            console.log(`[VideoSDK] Sending encoded video frame to worker: ${encoded.length} bytes`);
            this.videoWorker.postMessage({ type: 'video-frame', data: encoded });
        } catch (error) { 
            console.error('[VideoSDK] Error sending video frame:', error);
            this.emit('error', error); 
        }
    }

    sendAudioFrame(data: Uint8Array, sampleRate: number, channels: number): void {
        console.log(`[VideoSDK] sendAudioFrame called: ${data.length} bytes, ${sampleRate}Hz, ${channels}ch`);
        if (!this.audioWorker) {
            console.log('[VideoSDK] Audio worker not available');
            return;
        }
        const frame = proto.videosdk.AudioFrame.create({ data, sampleRate, channels });
        try {
            const encoded = Buffer.from(proto.videosdk.AudioFrame.encode(frame).finish());
            console.log(`[VideoSDK] Sending encoded audio frame to worker: ${encoded.length} bytes`);
            this.audioWorker.postMessage({ type: 'audio-frame', data: encoded });
        } catch (error) { 
            console.error('[VideoSDK] Error sending audio frame:', error);
            this.emit('error', error); 
        }
    }

    private cleanupProcess(): void {
        if (this.audioWorker) { this.audioWorker.terminate(); this.audioWorker = null; }
        if (this.videoWorker) { this.videoWorker.terminate(); this.videoWorker = null; }
        if (this.pythonProcess) { this.pythonProcess.kill(); this.pythonProcess = null; }
    }

    disconnect(): void {
        this.clearPendingRequests();
        if (this.controlSocket) { this.controlSocket.end(); this.controlSocket = null; }
        this.cleanupProcess();
        try { if (fs.existsSync(this.socketPath)) fs.unlinkSync(this.socketPath); } catch (err) { }
    }

    private createHandshakeBuffer(sessionId: string, pipeType: number): Uint8Array {
        const sessionIdBytes = Buffer.from(sessionId, 'utf8');
        const payload = Buffer.alloc(2 + sessionIdBytes.length + 2);
        let offset = 0;
        payload.writeUInt8(0x0A, offset++);
        payload.writeUInt8(sessionIdBytes.length, offset++);
        sessionIdBytes.copy(payload, offset);
        offset += sessionIdBytes.length;
        payload.writeUInt8(0x10, offset++);
        payload.writeUInt8(pipeType, offset++);
        return payload.subarray(0, offset);
    }

    static create = {
        room: (options: CreateRoomOptions) => RoomAPI.create(options)
    };

    static validate = {
        room: (roomId: string, token: string) => RoomAPI.validate(roomId, token)
    };

    static fetch = {
        room: (roomId: string, token: string) => RoomAPI.fetch(roomId, token),
        rooms: (token: string, options?: { page?: number; perPage?: number }) => RoomAPI.fetchAll(token, options),
        session: (sessionId: string, token: string) => SessionAPI.fetch(sessionId, token),
        sessions: (roomId: string, token: string, options?: { page?: number; perPage?: number }) => SessionAPI.fetchAll(roomId, token, options),
        participants: (sessionId: string, token: string) => SessionAPI.fetchParticipants(sessionId, token)
    };

    static deactivate = {
        room: (roomId: string, token: string) => RoomAPI.deactivate(roomId, token)
    };

    static end = {
        session: (sessionId: string, token: string) => SessionAPI.end(sessionId, token)
    };

    static remove = {
        participant: (sessionId: string, participantId: string, token: string) => SessionAPI.removeParticipant(sessionId, participantId, token)
    };

    static recording = {
        start: (roomId: string, token: string, config?: RecordingConfig) => RecordingAPI.start(roomId, token, config),
        stop: (roomId: string, token: string) => RecordingAPI.stop(roomId, token),
        fetch: (recordingId: string, token: string) => RecordingAPI.fetch(recordingId, token),
        fetchAll: (roomId: string, sessionId: string, token: string, options?: { page?: number; perPage?: number }) => RecordingAPI.fetchAll(roomId, sessionId, token, options),
        delete: (recordingId: string, token: string) => RecordingAPI.delete(recordingId, token)
    };

    static transcription = {
        start: (roomId: string, token: string) => TranscriptionAPI.start(roomId, token),
        stop: (roomId: string, token: string) => TranscriptionAPI.stop(roomId, token),
        fetch: (transcriptionId: string, token: string) => TranscriptionAPI.fetch(transcriptionId, token),
        fetchAll: (roomId: string, sessionId: string, token: string) => TranscriptionAPI.fetchAll(roomId, sessionId, token)
    };

    static rtmp = {
        start: (roomId: string, token: string, outputs: RTMPOutput[], config?: LivestreamConfig) => RTMPAPI.start(roomId, token, outputs, config),
        stop: (roomId: string, token: string) => RTMPAPI.stop(roomId, token),
        fetch: (rtmpId: string, token: string) => RTMPAPI.fetch(rtmpId, token),
        fetchAll: (roomId: string, sessionId: string, token: string, options?: { page?: number; perPage?: number }) => RTMPAPI.fetchAll(roomId, sessionId, token, options)
    };

    static hls = {
        start: (roomId: string, token: string, config?: HLSConfig) => HLSAPI.start(roomId, token, config),
        stop: (roomId: string, token: string) => HLSAPI.stop(roomId, token),
        fetch: (hlsId: string, token: string) => HLSAPI.fetch(hlsId, token),
        fetchAll: (roomId: string, sessionId: string, token: string, options?: { page?: number; perPage?: number }) => HLSAPI.fetchAll(roomId, sessionId, token, options),
        fetchArchive: (hlsId: string, token: string) => HLSAPI.fetchArchive(hlsId, token),
        fetchThumbnail: (hlsId: string, token: string) => HLSAPI.fetchThumbnail(hlsId, token),
        delete: (hlsId: string, token: string) => HLSAPI.delete(hlsId, token)
    };

    static whip = {
        createSession: (roomId: string, sdpOffer: string, token: string, participantId?: string) => WHIPAPI.createSession(roomId, sdpOffer, token, participantId),
        deleteSession: (sessionUrl: string, token: string) => WHIPAPI.deleteSession(sessionUrl, token),
        trickleICE: (sessionUrl: string, iceCandidate: string, token: string) => WHIPAPI.trickleICE(sessionUrl, iceCandidate, token)
    };

    static whep = {
        createSession: (roomId: string, sdpOffer: string, token: string, participantId?: string) => WHEPAPI.createSession(roomId, sdpOffer, token, participantId),
        deleteSession: (sessionUrl: string, token: string) => WHEPAPI.deleteSession(sessionUrl, token),
        trickleICE: (sessionUrl: string, iceCandidate: string, token: string) => WHEPAPI.trickleICE(sessionUrl, iceCandidate, token)
    };

    static telephone = {
        dial: (roomId: string, token: string, config: TelephoneCallConfig) => TelephoneAPI.dial(roomId, token, config),
        end: (callId: string, token: string) => TelephoneAPI.end(callId, token),
        fetch: (callId: string, token: string) => TelephoneAPI.fetch(callId, token),
        fetchAll: (token: string, filters?: any) => TelephoneAPI.fetchAll(token, filters)
    };

    static aiAgent = {
        startSession: (config: AIAgentConfig, token: string) => AIAgentAPI.startSession(config, token),
        endSession: (sessionId: string, token: string) => AIAgentAPI.endSession(sessionId, token),
        fetchSessions: (token: string, options?: { page?: number; perPage?: number }) => AIAgentAPI.fetchSessions(token, options),
        fetchDeployment: (deploymentId: string, tag: string, token: string) => AIAgentAPI.fetchDeployment(deploymentId, tag, token)
    };
}

export default VideoSDK;
module.exports = VideoSDK;
module.exports.default = VideoSDK;
