export interface SessionResponse {
    id: string;
    roomId: string;
    start: string;
    end?: string;
    participants: any[];
    createdAt: string;
    updatedAt: string;
}

export interface FetchSessionsResponse {
    page: number;
    perPage: number;
    total: number;
    data: SessionResponse[];
}

export interface ParticipantResponse {
    id: string;
    name?: string;
    joinedAt: string;
    leftAt?: string;
}

export interface FetchParticipantsResponse {
    page: number;
    perPage: number;
    total: number;
    data: ParticipantResponse[];
}
