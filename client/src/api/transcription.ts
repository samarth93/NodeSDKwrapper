import { HTTPClient } from './http-client';
import { AI_API_BASE_URL } from '../constants';
import { TranscriptionResponse, FetchTranscriptionsResponse } from '../types';

/**
 * API methods for managing meeting transcriptions.
 */
export class TranscriptionAPI {
    /**
     * Starts real-time transcription for a meeting.
     */
    static async start(roomId: string, token: string): Promise<{ id: string; message: string }> {
        return HTTPClient.request('POST', `${AI_API_BASE_URL}/realtime-transcriptions/start`, token, { roomId });
    }

    /**
     * Stops an active transcription.
     */
    static async stop(roomId: string, token: string): Promise<{ message: string }> {
        return HTTPClient.request('POST', `${AI_API_BASE_URL}/realtime-transcriptions/end`, token, { roomId });
    }

    /**
     * Fetches a specific post-meeting transcription.
     */
    static async fetch(transcriptionId: string, token: string): Promise<TranscriptionResponse> {
        return HTTPClient.request('GET', `${AI_API_BASE_URL}/post-transcriptions/${transcriptionId}`, token);
    }

    /**
     * Fetches all transcriptions for a room and session.
     */
    static async fetchAll(roomId: string, sessionId: string, token: string): Promise<FetchTranscriptionsResponse> {
        const endpoint = `${AI_API_BASE_URL}/post-transcriptions?roomId=${roomId}&sessionId=${sessionId}`;
        return HTTPClient.request('GET', endpoint, token);
    }
}
