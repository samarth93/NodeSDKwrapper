import { HTTPClient } from './http-client';
import { TelephoneCallConfig, TelephoneCallResponse, FetchTelephoneCallsResponse } from '../types';

/**
 * API methods for managing SIP/PSTN telephone calls.
 */
export class TelephoneAPI {
    static async dial(roomId: string, token: string, config: TelephoneCallConfig): Promise<TelephoneCallResponse> {
        return HTTPClient.request('POST', '/sip/call/dial', token, {
            roomId,
            phoneNumber: config.phoneNumber,
            countryCode: config.countryCode,
            name: config.name
        });
    }

    static async end(callId: string, token: string): Promise<TelephoneCallResponse> {
        return HTTPClient.request('POST', '/sip/call/end', token, { callId });
    }

    static async fetch(callId: string, token: string): Promise<TelephoneCallResponse> {
        return HTTPClient.request('GET', `/sip/call/${callId}`, token);
    }

    static async fetchAll(token: string, filters?: {
        roomId?: string;
        sessionId?: string;
        callId?: string;
        gatewayId?: string;
        ruleId?: string;
        type?: 'inbound' | 'outbound';
        page?: number;
        perPage?: number;
    }): Promise<FetchTelephoneCallsResponse> {
        let endpoint = '/sip/call';
        if (filters) {
            const params = new URLSearchParams();
            if (filters.roomId) params.append('roomId', filters.roomId);
            if (filters.sessionId) params.append('sessionId', filters.sessionId);
            if (filters.callId) params.append('callId', filters.callId);
            if (filters.gatewayId) params.append('gatewayId', filters.gatewayId);
            if (filters.ruleId) params.append('ruleId', filters.ruleId);
            if (filters.type) params.append('type', filters.type);
            if (filters.page) params.append('page', filters.page.toString());
            if (filters.perPage) params.append('perPage', filters.perPage.toString());
            if (params.toString()) endpoint += `?${params.toString()}`;
        }
        return HTTPClient.request('GET', endpoint, token);
    }
}
