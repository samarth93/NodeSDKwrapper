import { HTTPClient } from './http-client';
import { SessionResponse, FetchSessionsResponse, FetchParticipantsResponse } from '../types';

/**
 * API methods for managing VideoSDK sessions.
 */
export class SessionAPI {
    /**
     * Fetches details of a specific session.
     */
    static async fetch(sessionId: string, token: string): Promise<SessionResponse> {
        return HTTPClient.request('GET', `/sessions/${sessionId}`, token);
    }

    /**
     * Fetches all sessions for a room with optional pagination.
     */
    static async fetchAll(roomId: string, token: string, options?: { page?: number; perPage?: number }): Promise<FetchSessionsResponse> {
        let endpoint = `/sessions?roomId=${roomId}`;
        if (options) {
            if (options.page) endpoint += `&page=${options.page}`;
            if (options.perPage) endpoint += `&perPage=${options.perPage}`;
        }
        return HTTPClient.request('GET', endpoint, token);
    }

    /**
     * Fetches all participants in a session.
     */
    static async fetchParticipants(sessionId: string, token: string): Promise<FetchParticipantsResponse> {
        return HTTPClient.request('GET', `/sessions/${sessionId}/participants`, token);
    }

    /**
     * Ends an active session.
     */
    static async end(sessionId: string, token: string): Promise<{ message: string }> {
        return HTTPClient.request('POST', `/sessions/${sessionId}/end`, token);
    }

    /**
     * Removes a participant from a session.
     */
    static async removeParticipant(sessionId: string, participantId: string, token: string): Promise<{ message: string }> {
        return HTTPClient.request('DELETE', `/sessions/${sessionId}/participants/${participantId}`, token);
    }
}
