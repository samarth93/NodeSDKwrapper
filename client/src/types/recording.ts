export interface RecordingConfig {
    layout?: {
        type?: 'GRID' | 'SPOTLIGHT' | 'SIDEBAR';
        priority?: 'SPEAKER' | 'PIN';
        gridSize?: number;
    };
    theme?: 'DARK' | 'LIGHT' | 'DEFAULT';
    mode?: 'video-and-audio' | 'audio';
    quality?: 'low' | 'med' | 'high';
    orientation?: 'portrait' | 'landscape';
    templateUrl?: string;
    webhookUrl?: string;
    awsDirPath?: string;
    transcription?: {
        enabled: boolean;
        summary?: {
            enabled: boolean;
            prompt?: string;
        };
    };
}

export interface RecordingResponse {
    id: string;
    roomId: string;
    sessionId: string;
    status: string;
    file?: {
        fileUrl: string;
        filePath: string;
    };
    createdAt: string;
    updatedAt: string;
}

export interface FetchRecordingsResponse {
    page: number;
    perPage: number;
    total: number;
    data: RecordingResponse[];
}
