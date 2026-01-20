import { API_BASE_URL } from '../constants';
import { WHIPSession } from '../types';

/**
 * API methods for WHIP (WebRTC HTTP Ingestion Protocol).
 */
export class WHIPAPI {
    static async createSession(roomId: string, sdpOffer: string, token: string, participantId?: string): Promise<WHIPSession> {
        const https = await import('https');
        const url = new URL(`${API_BASE_URL}/whip?roomId=${roomId}${participantId ? `&participantId=${participantId}` : ''}`);

        return new Promise((resolve, reject) => {
            const req = https.request({
                hostname: url.hostname,
                port: 443,
                path: url.pathname + url.search,
                method: 'POST',
                headers: {
                    'Authorization': token,
                    'Content-Type': 'application/sdp'
                }
            }, (res) => {
                let data = '';
                res.on('data', (chunk) => data += chunk);
                res.on('end', () => {
                    if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                        const sessionUrl = res.headers['location'] as string;
                        const sessionId = sessionUrl?.split('/').pop() || '';
                        resolve({
                            sessionId,
                            sessionUrl,
                            sdpAnswer: data
                        });
                    } else {
                        reject(new Error(`Request failed with status ${res.statusCode}`));
                    }
                });
            });
            req.on('error', reject);
            req.write(sdpOffer);
            req.end();
        });
    }

    static async deleteSession(sessionUrl: string, token: string): Promise<{ message: string }> {
        const https = await import('https');
        const url = new URL(sessionUrl);

        return new Promise((resolve, reject) => {
            const req = https.request({
                hostname: url.hostname,
                port: 443,
                path: url.pathname,
                method: 'DELETE',
                headers: { 'Authorization': token }
            }, (res) => {
                let data = '';
                res.on('data', (chunk) => data += chunk);
                res.on('end', () => {
                    if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                        resolve({ message: 'WHIP session deleted successfully' });
                    } else {
                        reject(new Error(`Request failed with status ${res.statusCode}`));
                    }
                });
            });
            req.on('error', reject);
            req.end();
        });
    }

    static async trickleICE(sessionUrl: string, iceCandidate: string, token: string): Promise<{ message: string }> {
        const https = await import('https');
        const url = new URL(sessionUrl);

        return new Promise((resolve, reject) => {
            const req = https.request({
                hostname: url.hostname,
                port: 443,
                path: url.pathname,
                method: 'PATCH',
                headers: {
                    'Authorization': token,
                    'Content-Type': 'application/trickle-ice-sdpfrag'
                }
            }, (res) => {
                let data = '';
                res.on('data', (chunk) => data += chunk);
                res.on('end', () => {
                    if (res.statusCode && (res.statusCode === 204 || (res.statusCode >= 200 && res.statusCode < 300))) {
                        resolve({ message: 'ICE candidate sent successfully' });
                    } else if (res.statusCode === 405) {
                        reject(new Error('Trickle ICE not supported'));
                    } else {
                        reject(new Error(`Request failed with status ${res.statusCode}`));
                    }
                });
            });
            req.on('error', reject);
            req.write(iceCandidate);
            req.end();
        });
    }
}
