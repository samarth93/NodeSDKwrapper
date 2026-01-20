export interface RTMPOutput {
    url: string;
    streamKey: string;
}

export interface LivestreamConfig {
    layout?: {
        type?: 'GRID' | 'SPOTLIGHT' | 'SIDEBAR';
        priority?: 'SPEAKER' | 'PIN';
        gridSize?: number;
    };
    theme?: 'DARK' | 'LIGHT' | 'DEFAULT';
    mode?: 'video-and-audio' | 'audio';
    quality?: 'low' | 'med' | 'high';
    orientation?: 'portrait' | 'landscape';
}

export interface RTMPResponse {
    id: string;
    roomId: string;
    sessionId: string;
    status: string;
    outputs: RTMPOutput[];
    start?: string;
    end?: string;
    createdAt: string;
    updatedAt: string;
}

export interface FetchRTMPResponse {
    page: number;
    perPage: number;
    total: number;
    data: RTMPResponse[];
}
