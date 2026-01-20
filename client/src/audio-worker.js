const { parentPort, workerData } = require('worker_threads');
const net = require('net');
const path = require('path');
const protobuf = require('protobufjs');

// Load Protobuf definition
const protoPath = path.join(__dirname, 'proto', 'generated.json');
const root = protobuf.loadSync(protoPath);
const AudioFrame = root.lookupType('videosdk.AudioFrame');

const PROTOCOL = {
    MESSAGE_TYPE_HANDSHAKE: 9,
    MESSAGE_TYPE_AUDIO: 8,
    PIPE_TYPE: 1,
    FIELD_SESSION_ID: 0x0A,
    FIELD_PIPE_TYPE: 0x10,
    HEADER_SIZE: 5
};

const TARGET_SAMPLE_RATE = 48000;
const TARGET_CHANNELS = 2;

class AudioProcessor {
    constructor(socketPath, sessionId) {
        this.socketPath = socketPath;
        this.sessionId = sessionId;
        this.socket = null;
        this.isConnected = false;
        this.isReady = false;
    }

    connect() {
        console.log(`[AudioWorker] Connecting to socket: ${this.socketPath}`);
        this.socket = net.createConnection(this.socketPath, () => {
            console.log(`[AudioWorker] Connected to socket successfully`);
            this.socket.setNoDelay(true);
            this.isConnected = true;
            this.performHandshake();
            parentPort.postMessage({ type: 'connected' });
        });

        this.socket.on('data', (data) => this.handleIncomingData(data));

        this.socket.on('error', () => {
            this.isConnected = false;
            this.isReady = false;
            this.scheduleReconnect();
        });

        this.socket.on('close', () => {
            this.isConnected = false;
            this.isReady = false;
            this.scheduleReconnect();
        });
    }

    scheduleReconnect() {
        setTimeout(() => {
            this.connect();
        }, 1000);
    }

    performHandshake() {
        const sessionBytes = Buffer.from(this.sessionId, 'utf8');
        const payloadSize = 2 + sessionBytes.length + 2;
        const payload = Buffer.alloc(payloadSize);

        let offset = 0;
        payload.writeUInt8(PROTOCOL.FIELD_SESSION_ID, offset++);
        payload.writeUInt8(sessionBytes.length, offset++);
        sessionBytes.copy(payload, offset);
        offset += sessionBytes.length;
        payload.writeUInt8(PROTOCOL.FIELD_PIPE_TYPE, offset++);
        payload.writeUInt8(PROTOCOL.PIPE_TYPE, offset++);

        this.transmit(payload.subarray(0, offset), PROTOCOL.MESSAGE_TYPE_HANDSHAKE);
        this.isReady = true;
    }

    transmit(payload, messageType) {
        if (!this.socket || !this.isConnected) return;

        const header = Buffer.alloc(PROTOCOL.HEADER_SIZE);
        header.writeUInt32BE(payload.length + 1, 0);
        header.writeUInt8(messageType, 4);

        this.socket.write(header);
        this.socket.write(payload);
    }

    resample(input, inputRate, inputChannels) {
        if (inputRate === TARGET_SAMPLE_RATE && inputChannels === TARGET_CHANNELS) {
            return input;
        }

        const ratio = TARGET_SAMPLE_RATE / inputRate;
        const samplesPerChannel = input.length / (inputChannels * 2);
        const outputSamples = Math.floor(samplesPerChannel * ratio);
        const output = Buffer.alloc(outputSamples * TARGET_CHANNELS * 2);

        for (let i = 0; i < outputSamples; i++) {
            const srcIndex = Math.floor(i / ratio);
            const srcOffset = srcIndex * inputChannels * 2;

            for (let ch = 0; ch < TARGET_CHANNELS; ch++) {
                const inputCh = Math.min(ch, inputChannels - 1);
                const sample = input.readInt16LE(srcOffset + inputCh * 2);
                output.writeInt16LE(sample, (i * TARGET_CHANNELS + ch) * 2);
            }
        }

        return output;
    }

    processAndSend(msg) {
        if (!this.isReady) {
            console.log(`[AudioWorker] Not ready to process frame (isReady: ${this.isReady}, isConnected: ${this.isConnected})`);
            return;
        }

        console.log(`[AudioWorker] Processing audio frame: ${msg.data.length} bytes, sampleRate: ${msg.sampleRate}, channels: ${msg.channels}`);
        const sampleRate = msg.sampleRate || 48000;
        const channels = msg.channels || 2;

        // Convert Array data back to Buffer if needed
        let audioData = msg.data;
        if (Array.isArray(audioData)) {
            audioData = Buffer.from(audioData);
        }
        
        let processedData = audioData;

        if (sampleRate !== TARGET_SAMPLE_RATE || channels !== TARGET_CHANNELS) {
            processedData = this.resample(audioData, sampleRate, channels);
            console.log(`[AudioWorker] Resampled audio: ${audioData.length} -> ${processedData.length} bytes`);
        }

        const audioFrame = AudioFrame.create({
            data: processedData,
            sampleRate: TARGET_SAMPLE_RATE,
            channels: TARGET_CHANNELS,
            participantId: this.sessionId
        });

        const buffer = AudioFrame.encode(audioFrame).finish();
        console.log(`[AudioWorker] Encoded audio frame: ${buffer.length} bytes`);

        this.transmit(buffer, PROTOCOL.MESSAGE_TYPE_AUDIO);
        console.log(`[AudioWorker] Transmitted audio frame to socket`);
    }

    handleIncomingData(data) {
        // Buffer incoming data and parse audio frames
        this.receiveBuffer = Buffer.concat([this.receiveBuffer || Buffer.alloc(0), data]);
        
        while (this.receiveBuffer.length >= 5) { // Header size
            const messageLength = this.receiveBuffer.readUInt32BE(0);
            const messageType = this.receiveBuffer[4];
            
            if (this.receiveBuffer.length >= 5 + messageLength) {
                const messageData = this.receiveBuffer.subarray(5, 5 + messageLength);
                this.receiveBuffer = this.receiveBuffer.subarray(5 + messageLength);
                
                if (messageType === PROTOCOL.MESSAGE_TYPE_AUDIO) {
                    try {
                        const audioFrame = AudioFrame.decode(messageData);
                        // Forward received audio to main thread
                        parentPort.postMessage({ 
                            type: 'audio-frame-received', 
                            data: audioFrame 
                        });
                    } catch (error) {
                        console.error('Failed to decode audio frame:', error);
                    }
                }
            } else {
                break; // Wait for more data
            }
        }
    }

    disconnect() {
        if (this.socket) {
            this.socket.destroy();
            this.socket = null;
            this.isConnected = false;
            this.isReady = false;
        }
    }
}

const processor = new AudioProcessor(workerData.socketPath, workerData.sessionId);

parentPort.on('message', (message) => {
    const handlers = {
        connect: () => processor.connect(),
        encode: () => processor.processAndSend(message),
        'audio-frame': () => processor.transmit(message.data, PROTOCOL.MESSAGE_TYPE_AUDIO),
        disconnect: () => processor.disconnect()
    };

    const handler = handlers[message.type];
    if (handler) handler();
});
