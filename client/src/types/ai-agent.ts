export interface AIAgentConfig {
    deploymentId: string;
    tag?: string;
    envVariables?: Record<string, string>;
    metadata?: Record<string, any>;
    webhooks?: {
        url: string;
        events: string[];
    };
}

export interface AIAgentSession {
    sessionId: string;
    deploymentId: string;
    status: string;
    createdAt: string;
    updatedAt: string;
}

export interface FetchAIAgentSessionsResponse {
    page: number;
    perPage: number;
    total: number;
    data: AIAgentSession[];
}
