export interface ReplaySessionSummary {
    sessionId: string;
    startTime: string;
    endTime: string;
    basketPreset: string;
    feedMode: string;
    instrumentCount: number;
    framesBinBytes: number;
    framesIdxBytes: number;
}

export interface ReplayManifestInstrument {
    tag: string;
    securityId: number;
    exchangeSegment: string;
    tradingSymbol: string;
    displaySymbol: string;
    expiry: string;
    strike?: number;
    optionType?: string;
    instrumentType: string;
}

export interface ReplayManifest {
    sessionId: string;
    startTime: string;
    endTime: string;
    basketPreset: string;
    wsEndpoint: string;
    feedMode: string;
    recorderVersion: string;
    subscribePayloads: string[];
    instruments: ReplayManifestInstrument[];
}

export type ReplayState = 'IDLE' | 'PLAYING' | 'PAUSED' | 'STOPPED';

export interface ReplayStatus {
    state: ReplayState;
    sessionId: string | null;
    framesPushed: number;
    currentTimestampNanos: number;
    indexFilter: string | null;
}

export interface ReplayIndexEntry {
    name: string;
    instrumentCount: number;
}
