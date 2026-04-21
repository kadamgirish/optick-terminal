export interface TickData {
    symbol: string;
    type: 'INDEX' | 'EQUITY' | 'FUTURE' | 'OPTION';
    securityId: string;
    exchangeSegment: string;
    ltp: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    atp: number;
    buyQty: number;
    sellQty: number;
    ltq: number;
    oi: number;
    oiChange: number;
    prevDayOi: number;
    strikePrice: string;
    optionType: 'CE' | 'PE';
    expiryDate: string;
    tradingSymbol: string;
    timestamp: string;
    depth: DepthLevel[];
}

export interface DepthLevel {
    level: number;
    bidPrice: number;
    bidQty: number;
    askPrice: number;
    askQty: number;
}

export interface IndexInstrument {
    symbol: string;
    securityId: string;
    exchangeSegment: string;
    instrumentType: string;
    displayName: string;
    expiryDate: string;
    strikePrice: string;
    optionType: string;
    tradingSymbol: string;
}

export interface ApiResponse {
    success: boolean;
    message: string;
}

export interface WsStatus {
    connected: boolean;
    paused: boolean;
    subscribedInstruments: IndexInstrument[];
}

export type FeedSource = 'NONE' | 'LIVE' | 'REPLAY';

export interface DatasetSummary {
    sessionId: string;
    basketPreset: string;
    feedMode: string;
    startTime: string;
    endTime: string | null;
    durationSeconds: number;
    instrumentCount: number;
    framesBinSizeBytes: number;
    indexFileSizeBytes: number;
}

export interface ReplayLoadResponse {
    sessionId: string;
    totalFrames: number;
    sessionStart: string;
    durationSeconds: number;
}

export interface ReplayStatus {
    loaded: boolean;
    playing: boolean;
    paused: boolean;
    speed: number;
    cursor: number;
    totalFrames: number;
    progressPct: number;
    sessionStart: string | null;
    currentTime: string | null;
    sessionId: string | null;
}

