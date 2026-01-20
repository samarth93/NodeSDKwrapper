import { EventEmitter } from 'events';

export class MediaTrack extends EventEmitter {
    constructor(type, mediaProcessor) {
        super();
        this.type = type;
        this.mediaProcessor = mediaProcessor;
        this.isRecording = false;
        this.isSending = false;
    }

    record() {
        this.isRecording = true;
        this.emit('recording-started');
    }

    stop() {
        this.isRecording = false;
        this.isSending = false;
        this.emit('recording-stopped');
    }

    send() {
        this.isSending = true;
        this.emit('sending-started');
    }

    pause() {
        this.isSending = false;
        this.emit('sending-paused');
    }
}

export class VideoTrack extends MediaTrack {
    constructor(mediaProcessor) {
        super('video', mediaProcessor);
    }

    record() {
        super.record();
        // Video capture will be handled by media processor
    }

    send() {
        super.send();
        // Video sending will be handled by media processor
    }
}

export class AudioTrack extends MediaTrack {
    constructor(mediaProcessor) {
        super('audio', mediaProcessor);
    }

    record() {
        super.record();
        // Audio capture will be handled by media processor
    }

    send() {
        super.send();
        // Audio sending will be handled by media processor
    }
}