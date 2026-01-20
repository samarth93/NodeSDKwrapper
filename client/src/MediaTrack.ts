import { EventEmitter } from 'events';

export interface MediaTrack {
    record(): void;
    stop(): void;
    send(): void;
    pause(): void;
    on(event: 'recording-started', listener: () => void): this;
    on(event: 'recording-stopped', listener: () => void): this;
    on(event: 'sending-started', listener: () => void): this;
    on(event: 'sending-paused', listener: () => void): this;
}

export class MediaTrackBase extends EventEmitter implements MediaTrack {
    protected isRecording = false;
    protected isSending = false;

    record(): void {
        this.isRecording = true;
        this.emit('recording-started');
    }

    stop(): void {
        this.isRecording = false;
        this.isSending = false;
        this.emit('recording-stopped');
    }

    send(): void {
        this.isSending = true;
        this.emit('sending-started');
    }

    pause(): void {
        this.isSending = false;
        this.emit('sending-paused');
    }
}

export class VideoTrack extends MediaTrackBase {
    constructor() {
        super();
    }
}

export class AudioTrack extends MediaTrackBase {
    constructor() {
        super();
    }
}