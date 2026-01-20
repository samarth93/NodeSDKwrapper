import * as https from 'https';
import * as http from 'http';
import { API_BASE_URL } from '../constants';

/**
 * HTTP client for making API requests to VideoSDK REST API.
 * Handles both JSON and plain text responses automatically.
 */
export class HTTPClient {
    /**
     * Makes an HTTP request to the VideoSDK API.
     * @param method HTTP method (GET, POST, PUT, DELETE, PATCH)
     * @param endpoint API endpoint path or full URL
     * @param token Authentication token
     * @param body Optional request body
     * @returns Promise resolving to the response data
     */
    static async request<T>(method: string, endpoint: string, token: string, body?: any): Promise<T> {
        const url = endpoint.startsWith('http') ? new URL(endpoint) : new URL(`${API_BASE_URL}${endpoint}`);
        const client = url.protocol === 'http:' ? http : https;
        const port = url.port ? parseInt(url.port) : (url.protocol === 'http:' ? 80 : 443);

        return new Promise((resolve, reject) => {
            const req = client.request({
                hostname: url.hostname,
                port,
                path: url.pathname + url.search,
                method,
                headers: { 'Authorization': token, 'Content-Type': 'application/json' }
            }, (res) => {
                let data = '';
                res.on('data', (chunk) => data += chunk);
                res.on('end', () => {
                    let response;
                    const isJson = res.headers['content-type']?.includes('application/json');

                    if (data && data.trim()) {
                        try {
                            response = JSON.parse(data);
                        } catch (error) {
                            if (isJson) {
                                console.warn('[HTTPClient] Failed to parse expected JSON response:', error);
                            }
                            response = data;
                        }
                    } else {
                        response = {};
                    }

                    if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                        resolve(response as T);
                    } else {
                        let message = `Request failed with status ${res.statusCode}`;
                        if (typeof response === 'object' && response !== null) {
                            const r = response as any;
                            message = r.message || r.error || message;
                        } else if (typeof response === 'string' && response.length > 0) {
                            message = response;
                        }

                        reject(new Error(message));
                    }
                });
            });
            req.on('error', (err) => reject(new Error(`Network request failed: ${err.message}`)));

            if (body) {
                req.write(JSON.stringify(body));
            }
            req.end();
        });
    }
}
