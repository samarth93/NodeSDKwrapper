export interface CreateRoomOptions {
    token: string;
    customRoomId?: string;
    webhook?: {
        endPoint?: string;
        events?: string[];
    };
    autoCloseConfig?: {
        type?: 'session-end' | 'deactivate-user';
        duration?: number;
    };
    autoStartConfig?: {
        recording?: {
            type?: 'individual' | 'composite';
            config?: any;
        };
        hls?: {
            config?: any;
        };
    };
}

export interface RoomResponse {
    roomId: string;
    disabled: boolean;
    createdAt: string;
    updatedAt: string;
    webhook?: {
        endPoint?: string;
        events?: string[];
    };
    autoCloseConfig?: any;
    autoStartConfig?: any;
}

export interface FetchRoomsResponse {
    page: number;
    perPage: number;
    total: number;
    data: RoomResponse[];
}
