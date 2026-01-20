import { Worker } from 'worker_threads';
import path from 'path';
import { EventEmitter } from 'events';
import { VideoTrack, AudioTrack, MediaTrack } from './MediaTrack';

interface VideoFrame {
    data: Buffer;
    width: number;
    height: number;
    format?: 'rgba' | 'rgb' | 'yuv420p';
}

interface AudioFrame {
    data: Buffer;
    sampleRate?: number;
    channels?: number;
}

export class MediaProcessor extends EventEmitter {
    private videoWorker: Worker | null = null;
    private audioWorker: Worker | null = null;
    private socketPath: string;
    private sessionId: string;
    private isInitialized = false;

    constructor(socketPath: string, sessionId: string) {
        super();
        this.socketPath = socketPath;
        this.sessionId = sessionId;
    }

    async initialize(): Promise<void> {
        if (this.isInitialized) {
            console.log('[MediaProcessor] Already initialized');
            return;
        }

        console.log(`[MediaProcessor] Initializing workers with socket: ${this.socketPath}, session: ${this.sessionId}`);
        
        const videoWorkerPath = path.join(__dirname, 'video-worker.js');
        const audioWorkerPath = path.join(__dirname, 'audio-worker.js');

        this.videoWorker = new Worker(videoWorkerPath, {
            workerData: { socketPath: this.socketPath, sessionId: this.sessionId }
        });

        this.audioWorker = new Worker(audioWorkerPath, {
            workerData: { socketPath: this.socketPath, sessionId: this.sessionId }
        });

        console.log('[MediaProcessor] Workers created, connecting...');
        this.videoWorker.postMessage({ type: 'connect' });
        this.audioWorker.postMessage({ type: 'connect' });

        this.videoWorker.on('message', (msg) => {
            console.log(`[MediaProcessor] Video worker message: ${msg.type}`);
            if (msg.type === 'connected') {
                console.log('[MediaProcessor] Video worker connected');
            }
            if (msg.type === 'frame') {
                this.emit('video-frame', msg.data);
            }
        });

        this.audioWorker.on('message', (msg) => {
            console.log(`[MediaProcessor] Audio worker message: ${msg.type}`);
            if (msg.type === 'connected') {
                console.log('[MediaProcessor] Audio worker connected');
            }
            if (msg.type === 'frame') {
                this.emit('audio-frame', msg.data);
            }
        });

        this.isInitialized = true;
        console.log('[MediaProcessor] Initialization complete');
    }

    sendVideo(frame: VideoFrame): void {
        if (!this.videoWorker) {
            console.error('[MediaProcessor] Video worker not initialized');
            throw new Error('Video worker not initialized');
        }

        console.log(`[MediaProcessor] Sending video frame: ${frame.data.length} bytes, ${frame.width}x${frame.height}`);
        const format = frame.format || 'rgba';
        this.videoWorker.postMessage({
            type: 'encode',
            data: frame.data,
            width: frame.width,
            height: frame.height,
            format
        });
    }

    sendAudio(frame: AudioFrame): void {
        if (!this.audioWorker) {
            console.error('[MediaProcessor] Audio worker not initialized');
            throw new Error('Audio worker not initialized');
        }

        console.log(`[MediaProcessor] Sending audio frame: ${frame.data.length} bytes`);
        const sampleRate = frame.sampleRate || 48000;
        const channels = frame.channels || 2;

        this.audioWorker.postMessage({
            type: 'encode',
            data: frame.data,
            sampleRate,
            channels
        });
    }

    destroy(): void {
        if (this.videoWorker) {
            this.videoWorker.terminate();
            this.videoWorker = null;
        }
        if (this.audioWorker) {
            this.audioWorker.terminate();
            this.audioWorker = null;
        }
        this.isInitialized = false;
    }
}
