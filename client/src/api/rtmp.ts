import { HTTPClient } from './http-client';
import { RTMPOutput, LivestreamConfig, RTMPResponse, FetchRTMPResponse } from '../types';

/**
 * API methods for managing RTMP livestreams.
 */
export class RTMPAPI {
    static async start(roomId: string, token: string, outputs: RTMPOutput[], config?: LivestreamConfig): Promise<{ id: string; message: string }> {
        const body: any = { roomId, outputs };
        if (config) {
            body.config = {};
            if (config.layout) body.config.layout = config.layout;
            if (config.theme) body.config.theme = config.theme;
            if (config.mode) body.config.mode = config.mode;
            if (config.quality) body.config.quality = config.quality;
            if (config.orientation) body.config.orientation = config.orientation;
        }
        return HTTPClient.request('POST', '/livestreams/start', token, body);
    }

    static async stop(roomId: string, token: string): Promise<{ message: string }> {
        return HTTPClient.request('POST', '/livestreams/stop', token, { roomId });
    }

    static async fetch(rtmpId: string, token: string): Promise<RTMPResponse> {
        return HTTPClient.request('GET', `/livestreams/${rtmpId}`, token);
    }

    static async fetchAll(roomId: string, sessionId: string, token: string, options?: { page?: number; perPage?: number }): Promise<FetchRTMPResponse> {
        let endpoint = `/livestreams?roomId=${roomId}&sessionId=${sessionId}`;
        if (options) {
            if (options.page) endpoint += `&page=${options.page}`;
            if (options.perPage) endpoint += `&perPage=${options.perPage}`;
        }
        return HTTPClient.request('GET', endpoint, token);
    }
}
