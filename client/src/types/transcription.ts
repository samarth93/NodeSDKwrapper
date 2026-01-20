export interface TranscriptionResponse {
    id: string;
    roomId: string;
    sessionId: string;
    status: string;
    text?: string;
    file?: {
        fileUrl: string;
        filePath: string;
    };
    createdAt: string;
    updatedAt: string;
}

export interface FetchTranscriptionsResponse {
    data?: TranscriptionResponse[];
    transcriptions?: TranscriptionResponse[];
}
