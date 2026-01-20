export interface TelephoneCallConfig {
    phoneNumber: string;
    countryCode: string;
    name?: string;
}

export interface TelephoneCallResponse {
    callId: string;
    roomId: string;
    sessionId: string;
    status: string;
    sipCallTo: string;
    sipCallFrom: string;
    timelog: any[];
    createdAt: string;
    updatedAt: string;
}

export interface FetchTelephoneCallsResponse {
    page: number;
    perPage: number;
    total: number;
    data: TelephoneCallResponse[];
}
