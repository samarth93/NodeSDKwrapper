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
        const https = await import('https');
        const url = endpoint.startsWith('http') ? new URL(endpoint) : new URL(`${API_BASE_URL}${endpoint}`);

        return new Promise((resolve, reject) => {
            const req = https.request({
                hostname: url.hostname,
                port: 443,
                path: url.pathname + url.search,
                method,
                headers: { 'Authorization': token, 'Content-Type': 'application/json' }
            }, (res) => {
                let data = '';
                res.on('data', (chunk) => data += chunk);
                res.on('end', () => {
                    let response;
                    try {
                        response = data ? JSON.parse(data) : {};
                    } catch (error) {
                        response = data;
                    }

                    if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                        resolve(response as T);
                    } else {
                        const message = (typeof response === 'object' && response !== null)
                            ? (response.message || `Request failed with status ${res.statusCode}`)
                            : (response || `Request failed with status ${res.statusCode}`);
                        reject(new Error(message));
                    }
                });
            });
            req.on('error', reject);
            if (body) req.write(JSON.stringify(body));
            req.end();
        });
    }
}
