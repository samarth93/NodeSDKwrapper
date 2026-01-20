const { parentPort, workerData } = require('worker_threads');
const net = require('net');
const path = require('path');
const protobuf = require('protobufjs');

// Load Protobuf definition
const protoPath = path.join(__dirname, 'proto', 'generated.json');
const root = protobuf.loadSync(protoPath);
const VideoFrame = root.lookupType('videosdk.VideoFrame');

const PROTOCOL = {
    MESSAGE_TYPE_HANDSHAKE: 9,
    MESSAGE_TYPE_VIDEO: 7,
    PIPE_TYPE: 2,
    FIELD_SESSION_ID: 0x0A,
    FIELD_PIPE_TYPE: 0x10,
    HEADER_SIZE: 5
};

class VideoProcessor {
    constructor(socketPath, sessionId) {
        this.socketPath = socketPath;
        this.sessionId = sessionId;
        this.socket = null;
        this.isConnected = false;
        this.isReady = false;
    }

    connect() {
        console.log(`[VideoWorker] Connecting to socket: ${this.socketPath}`);
        this.socket = net.createConnection(this.socketPath, () => {
            console.log(`[VideoWorker] Connected to socket successfully`);
            this.socket.setNoDelay(true);
            this.isConnected = true;
            this.performHandshake();
            parentPort.postMessage({ type: 'connected' });
        });

        this.socket.on('error', (err) => {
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

    rgbaToYuv420p(rgba, width, height) {
        const frameSize = width * height;
        const yuv = Buffer.alloc(frameSize * 1.5);

        let yIndex = 0;
        let uIndex = frameSize;
        let vIndex = frameSize + (frameSize / 4);

        for (let j = 0; j < height; j++) {
            for (let i = 0; i < width; i++) {
                const rgbaIndex = (j * width + i) * 4;
                const r = rgba[rgbaIndex];
                const g = rgba[rgbaIndex + 1];
                const b = rgba[rgbaIndex + 2];

                const y = ((66 * r + 129 * g + 25 * b + 128) >> 8) + 16;
                yuv[yIndex++] = Math.min(Math.max(y, 0), 255);

                if (j % 2 === 0 && i % 2 === 0) {
                    const u = ((-38 * r - 74 * g + 112 * b + 128) >> 8) + 128;
                    const v = ((112 * r - 94 * g - 18 * b + 128) >> 8) + 128;
                    yuv[uIndex++] = Math.min(Math.max(u, 0), 255);
                    yuv[vIndex++] = Math.min(Math.max(v, 0), 255);
                }
            }
        }

        return yuv;
    }

    processAndSend(msg) {
        if (!this.isReady) {
            console.log(`[VideoWorker] Not ready to process frame (isReady: ${this.isReady}, isConnected: ${this.isConnected})`);
            return;
        }

        console.log(`[VideoWorker] Processing video frame: ${msg.data.length} bytes, ${msg.width}x${msg.height}, format: ${msg.format}`);
        
        // Send RGBA data directly to Python server - Python will handle conversion
        const videoFrame = VideoFrame.create({
            data: msg.data,
            width: msg.width,
            height: msg.height,
            timestamp: Date.now(),
            participantId: this.sessionId
        });

        const buffer = VideoFrame.encode(videoFrame).finish();
        console.log(`[VideoWorker] Encoded video frame: ${buffer.length} bytes`);

        this.transmit(buffer, PROTOCOL.MESSAGE_TYPE_VIDEO);
        console.log(`[VideoWorker] Transmitted video frame to socket`);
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

const processor = new VideoProcessor(workerData.socketPath, workerData.sessionId);

parentPort.on('message', (message) => {
    if (message.type === 'encode') {
        // console.log('[Video Worker] Encoding frame');
    }
    const handlers = {
        connect: () => {
            processor.connect();
        },
        encode: () => processor.processAndSend(message),
        'video-frame': () => processor.transmit(message.data, PROTOCOL.MESSAGE_TYPE_VIDEO),
        disconnect: () => processor.disconnect()
    };

    const handler = handlers[message.type];
    if (handler) handler();
});
