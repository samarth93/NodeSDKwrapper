import { AI_API_BASE_URL } from '../constants';
import { AIAgentConfig, AIAgentSession, FetchAIAgentSessionsResponse } from '../types';

/**
 * API methods for managing AI agent sessions.
 */
export class AIAgentAPI {
    static async startSession(config: AIAgentConfig, token: string): Promise<AIAgentSession> {
        const https = await import('https');
        const body: any = {
            deploymentId: config.deploymentId
        };
        if (config.tag) body.tag = config.tag;
        if (config.envVariables) body.envVariables = config.envVariables;
        if (config.metadata) body.metadata = config.metadata;
        if (config.webhooks) body.webhooks = config.webhooks;

        const url = new URL(`${AI_API_BASE_URL}/ai-deployment-sessions/start`);

        return new Promise((resolve, reject) => {
            const req = https.request({
                hostname: url.hostname,
                port: 443,
                path: url.pathname,
                method: 'POST',
                headers: {
                    'Authorization': token,
                    'Content-Type': 'application/json'
                }
            }, (res) => {
                let data = '';
                res.on('data', (chunk) => data += chunk);
                res.on('end', () => {
                    try {
                        const response = JSON.parse(data);
                        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                            resolve(response);
                        } else {
                            reject(new Error(response.message || `Request failed with status ${res.statusCode}`));
                        }
                    } catch (error) {
                        reject(error);
                    }
                });
            });
            req.on('error', reject);
            req.write(JSON.stringify(body));
            req.end();
        });
    }

    static async endSession(sessionId: string, token: string): Promise<{ message: string }> {
        const https = await import('https');
        const url = new URL(`${AI_API_BASE_URL}/ai-deployment-sessions/end`);

        return new Promise((resolve, reject) => {
            const req = https.request({
                hostname: url.hostname,
                port: 443,
                path: url.pathname,
                method: 'POST',
                headers: {
                    'Authorization': token,
                    'Content-Type': 'application/json'
                }
            }, (res) => {
                let data = '';
                res.on('data', (chunk) => data += chunk);
                res.on('end', () => {
                    try {
                        const response = JSON.parse(data);
                        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                            resolve(response);
                        } else {
                            reject(new Error(response.message || `Request failed with status ${res.statusCode}`));
                        }
                    } catch (error) {
                        reject(error);
                    }
                });
            });
            req.on('error', reject);
            req.write(JSON.stringify({ sessionId }));
            req.end();
        });
    }

    static async fetchSessions(token: string, options?: { page?: number; perPage?: number }): Promise<FetchAIAgentSessionsResponse> {
        let endpoint = `${AI_API_BASE_URL}/ai-deployment-sessions`;
        if (options) {
            const params = new URLSearchParams();
            if (options.page) params.append('page', options.page.toString());
            if (options.perPage) params.append('perPage', options.perPage.toString());
            if (params.toString()) endpoint += `?${params.toString()}`;
        }

        const https = await import('https');
        const url = new URL(endpoint);

        return new Promise((resolve, reject) => {
            const req = https.request({
                hostname: url.hostname,
                port: 443,
                path: url.pathname + url.search,
                method: 'GET',
                headers: { 'Authorization': token }
            }, (res) => {
                let data = '';
                res.on('data', (chunk) => data += chunk);
                res.on('end', () => {
                    try {
                        const response = JSON.parse(data);
                        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                            resolve(response);
                        } else {
                            reject(new Error(response.message || `Request failed with status ${res.statusCode}`));
                        }
                    } catch (error) {
                        reject(error);
                    }
                });
            });
            req.on('error', reject);
            req.end();
        });
    }

    static async fetchDeployment(deploymentId: string, tag: string, token: string): Promise<any> {
        const https = await import('https');
        const url = new URL(`${AI_API_BASE_URL}/ai-deployments/${deploymentId}/${tag}`);

        return new Promise((resolve, reject) => {
            const req = https.request({
                hostname: url.hostname,
                port: 443,
                path: url.pathname,
                method: 'GET',
                headers: { 'Authorization': token }
            }, (res) => {
                let data = '';
                res.on('data', (chunk) => data += chunk);
                res.on('end', () => {
                    try {
                        const response = JSON.parse(data);
                        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                            resolve(response);
                        } else {
                            reject(new Error(response.message || `Request failed with status ${res.statusCode}`));
                        }
                    } catch (error) {
                        reject(error);
                    }
                });
            });
            req.on('error', reject);
            req.end();
        });
    }
}
