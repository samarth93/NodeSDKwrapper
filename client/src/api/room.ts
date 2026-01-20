import { HTTPClient } from './http-client';
import { CreateRoomOptions, RoomResponse, FetchRoomsResponse } from '../types';

/**
 * API methods for managing VideoSDK rooms.
 */
export class RoomAPI {
    /**
     * Creates a new room with optional configuration.
     */
    static async create(options: CreateRoomOptions): Promise<RoomResponse> {
        const body: any = {};
        if (options.customRoomId) body.customRoomId = options.customRoomId;
        if (options.webhook) body.webhook = options.webhook;
        if (options.autoCloseConfig) body.autoCloseConfig = options.autoCloseConfig;
        if (options.autoStartConfig) body.autoStartConfig = options.autoStartConfig;
        return HTTPClient.request('POST', '/rooms', options.token, Object.keys(body).length > 0 ? body : undefined);
    }

    /**
     * Validates if a room ID exists and is active.
     */
    static async validate(roomId: string, token: string): Promise<RoomResponse> {
        return HTTPClient.request('GET', `/rooms/validate/${roomId}`, token);
    }

    /**
     * Fetches details of a specific room.
     */
    static async fetch(roomId: string, token: string): Promise<RoomResponse> {
        return HTTPClient.request('GET', `/rooms/${roomId}`, token);
    }

    /**
     * Fetches a list of all rooms with optional pagination.
     */
    static async fetchAll(token: string, options?: { page?: number; perPage?: number }): Promise<FetchRoomsResponse> {
        let endpoint = '/rooms';
        if (options) {
            const params = new URLSearchParams();
            if (options.page) params.append('page', options.page.toString());
            if (options.perPage) params.append('perPage', options.perPage.toString());
            if (params.toString()) endpoint += `?${params.toString()}`;
        }
        return HTTPClient.request('GET', endpoint, token);
    }

    /**
     * Deactivates a room, preventing new participants from joining.
     */
    static async deactivate(roomId: string, token: string): Promise<RoomResponse> {
        return HTTPClient.request('POST', `/rooms/deactivate/${roomId}`, token);
    }
}
