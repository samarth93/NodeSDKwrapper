import { HTTPClient } from './http-client';
import { RecordingConfig, RecordingResponse, FetchRecordingsResponse } from '../types';

/**
 * API methods for managing meeting recordings.
 */
export class RecordingAPI {
    /**
     * Starts recording a meeting session with optional configuration.
     */
    static async start(roomId: string, token: string, config?: RecordingConfig): Promise<{ id: string; message: string }> {
        const body: any = { roomId };
        if (config) {
            if (config.layout) body.config = { layout: config.layout };
            if (config.theme) {
                if (!body.config) body.config = {};
                body.config.theme = config.theme;
            }
            if (config.mode) {
                if (!body.config) body.config = {};
                body.config.mode = config.mode;
            }
            if (config.quality) {
                if (!body.config) body.config = {};
                body.config.quality = config.quality;
            }
            if (config.orientation) {
                if (!body.config) body.config = {};
                body.config.orientation = config.orientation;
            }
            if (config.templateUrl) body.templateUrl = config.templateUrl;
            if (config.webhookUrl) body.webhookUrl = config.webhookUrl;
            if (config.awsDirPath) body.awsDirPath = config.awsDirPath;
            if (config.transcription) body.transcription = config.transcription;
        }
        return HTTPClient.request('POST', '/recordings/start', token, body);
    }

    /**
     * Stops an active recording.
     */
    static async stop(roomId: string, token: string): Promise<{ message: string }> {
        return HTTPClient.request('POST', '/recordings/stop', token, { roomId });
    }

    /**
     * Fetches details of a specific recording.
     */
    static async fetch(recordingId: string, token: string): Promise<RecordingResponse> {
        return HTTPClient.request('GET', `/recordings/${recordingId}`, token);
    }

    /**
     * Fetches all recordings for a room and session with optional pagination.
     */
    static async fetchAll(roomId: string, sessionId: string, token: string, options?: { page?: number; perPage?: number }): Promise<FetchRecordingsResponse> {
        let endpoint = `/recordings?roomId=${roomId}&sessionId=${sessionId}`;
        if (options) {
            if (options.page) endpoint += `&page=${options.page}`;
            if (options.perPage) endpoint += `&perPage=${options.perPage}`;
        }
        return HTTPClient.request('GET', endpoint, token);
    }

    /**
     * Deletes a recording.
     */
    static async delete(recordingId: string, token: string): Promise<{ message: string }> {
        return HTTPClient.request('DELETE', `/recordings/${recordingId}`, token);
    }
}
