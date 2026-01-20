export interface HLSConfig {
    layout?: {
        type?: 'GRID' | 'SPOTLIGHT' | 'SIDEBAR';
        priority?: 'SPEAKER' | 'PIN';
        gridSize?: number;
    };
    theme?: 'DARK' | 'LIGHT' | 'DEFAULT';
    mode?: 'video-and-audio' | 'audio';
    quality?: 'low' | 'med' | 'high';
    orientation?: 'portrait' | 'landscape';
    recording?: {
        enabled: boolean;
    };
}

export interface HLSResponse {
    id: string;
    roomId: string;
    sessionId: string;
    status: string;
    playbackHlsUrl?: string;
    downstreamUrl?: string;
    start?: string;
    end?: string;
    createdAt: string;
    updatedAt: string;
}

export interface FetchHLSResponse {
    page: number;
    perPage: number;
    total: number;
    data: HLSResponse[];
}
