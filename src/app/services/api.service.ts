import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import { ApiResponse, IndexInstrument, WsStatus } from '../models/tick-data.model';
import { ReplayIndexEntry, ReplayManifest, ReplaySessionSummary, ReplayStatus } from '../models/replay.model';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ApiService {
    private baseUrl = environment.apiUrl;

    /** Emits the set of valid securityIds after subscribe/unsubscribe/disconnect */
    validSecurityIds$ = new Subject<Set<string>>();

    /** Tracks currently subscribed index names */
    subscribedIndices$ = new BehaviorSubject<string[]>([]);

    constructor(private http: HttpClient) { }

    subscribe(symbol: string): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(
            `${this.baseUrl}/api/instruments/subscribe`,
            null,
            { params: { symbol } }
        );
    }

    unsubscribe(symbol: string): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(
            `${this.baseUrl}/api/instruments/unsubscribe`,
            null,
            { params: { symbol } }
        );
    }

    /** Fetch remaining instruments and emit their securityIds for data pruning */
    emitValidSecurityIds(): void {
        this.getSubscribedInstruments().subscribe({
            next: instruments => {
                const ids = new Set(instruments.map(i => String(i.securityId)));
                this.validSecurityIds$.next(ids);
            },
            error: (err) => {
                console.error('[ApiService] Failed to fetch instruments:', err);
                this.validSecurityIds$.next(new Set());
            },
        });
    }

    /** Emit empty set to clear all component data */
    emitClearAll(): void {
        this.validSecurityIds$.next(new Set());
    }

    getWsStatus(): Observable<WsStatus> {
        return this.http.get<WsStatus>(`${this.baseUrl}/api/ws/status`);
    }

    getSubscribedInstruments(): Observable<IndexInstrument[]> {
        return this.http.get<IndexInstrument[]>(`${this.baseUrl}/api/ws/subscribed-instruments`);
    }

    /** Returns instruments belonging to a specific subscribed index */
    getSubscribedByIndex(symbol: string): Observable<IndexInstrument[]> {
        return this.http.get<IndexInstrument[]>(`${this.baseUrl}/api/instruments/subscribed-by-index/${encodeURIComponent(symbol)}`);
    }

    /** Returns the list of currently active subscribed index names (for page-reload restoration) */
    getSubscribedGroups(): Observable<string[]> {
        return this.http.get<string[]>(`${this.baseUrl}/api/instruments/subscribed-groups`);
    }

    disconnect(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/api/ws/disconnect`, null);
    }

    pause(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/api/ws/pause`, null);
    }

    resume(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/api/ws/resume`, null);
    }

    getIndices(): Observable<IndexInstrument[]> {
        return this.http.get<IndexInstrument[]>(`${this.baseUrl}/api/indices`);
    }

    // ── Replay ────────────────────────────────────────────────────────────

    listReplaySessions(): Observable<ReplaySessionSummary[]> {
        return this.http.get<ReplaySessionSummary[]>(`${this.baseUrl}/api/replay/sessions`);
    }

    getReplayManifest(sessionId: string): Observable<ReplayManifest> {
        return this.http.get<ReplayManifest>(
            `${this.baseUrl}/api/replay/sessions/${encodeURIComponent(sessionId)}/manifest`
        );
    }

    listReplayIndices(sessionId: string): Observable<ReplayIndexEntry[]> {
        return this.http.get<ReplayIndexEntry[]>(
            `${this.baseUrl}/api/replay/sessions/${encodeURIComponent(sessionId)}/indices`
        );
    }

    startReplay(sessionId: string, speed: number, index?: string): Observable<ApiResponse> {
        const params: Record<string, string> = { session: sessionId, speed: String(speed) };
        if (index && index.trim()) {
            params['index'] = index.trim();
        }
        return this.http.post<ApiResponse>(
            `${this.baseUrl}/api/replay/start`,
            null,
            { params }
        );
    }

    pauseReplay(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/api/replay/pause`, null);
    }

    resumeReplay(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/api/replay/resume`, null);
    }

    stopReplay(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/api/replay/stop`, null);
    }

    getReplayStatus(): Observable<ReplayStatus> {
        return this.http.get<ReplayStatus>(`${this.baseUrl}/api/replay/status`);
    }
}
