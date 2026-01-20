import { HTTPClient } from './http-client';
import { HLSConfig, HLSResponse, FetchHLSResponse } from '../types';

/**
 * API methods for managing HLS (HTTP Live Streaming).
 */
export class HLSAPI {
    static async start(roomId: string, token: string, config?: HLSConfig): Promise<{ id: string; message: string; downstreamUrl?: string }> {
        const body: any = { roomId };
        if (config) {
            body.config = {};
            if (config.layout) body.config.layout = config.layout;
            if (config.theme) body.config.theme = config.theme;
            if (config.mode) body.config.mode = config.mode;
            if (config.quality) body.config.quality = config.quality;
            if (config.orientation) body.config.orientation = config.orientation;
            if (config.recording) body.config.recording = config.recording;
        }
        return HTTPClient.request('POST', '/hls/start', token, body);
    }

    static async stop(roomId: string, token: string): Promise<{ message: string }> {
        return HTTPClient.request('POST', '/hls/stop', token, { roomId });
    }

    static async fetch(hlsId: string, token: string): Promise<HLSResponse> {
        return HTTPClient.request('GET', `/hls/${hlsId}`, token);
    }

    static async fetchAll(roomId: string, sessionId: string, token: string, options?: { page?: number; perPage?: number }): Promise<FetchHLSResponse> {
        let endpoint = `/hls?roomId=${roomId}&sessionId=${sessionId}`;
        if (options) {
            if (options.page) endpoint += `&page=${options.page}`;
            if (options.perPage) endpoint += `&perPage=${options.perPage}`;
        }
        return HTTPClient.request('GET', endpoint, token);
    }

    static async fetchArchive(hlsId: string, token: string): Promise<any> {
        return HTTPClient.request('GET', `/hls/${hlsId}/archive`, token);
    }

    static async fetchThumbnail(hlsId: string, token: string): Promise<any> {
        return HTTPClient.request('GET', `/hls/${hlsId}/thumbnail`, token);
    }

    static async delete(hlsId: string, token: string): Promise<{ message: string }> {
        return HTTPClient.request('DELETE', `/hls/${hlsId}`, token);
    }
}
