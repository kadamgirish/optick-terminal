import { Injectable, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, Subscription, interval, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import {
    ApiResponse,
    DatasetSummary,
    ReplayLoadResponse,
    ReplayStatus,
} from '../models/tick-data.model';

@Injectable({ providedIn: 'root' })
export class ReplayService implements OnDestroy {
    private baseUrl = `${environment.apiUrl}/api/replay`;

    /** Single shared replay-status stream consumed by all components. */
    readonly status$ = new BehaviorSubject<ReplayStatus | null>(null);

    private pollSub: Subscription | null = null;
    private subscribers = 0;

    constructor(private http: HttpClient) { }

    getDatasets(): Observable<DatasetSummary[]> {
        return this.http.get<DatasetSummary[]>(`${this.baseUrl}/datasets`);
    }

    load(sessionId: string): Observable<ReplayLoadResponse> {
        return this.http.post<ReplayLoadResponse>(`${this.baseUrl}/load`, null, {
            params: { sessionId },
        });
    }

    start(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/start`, null);
    }

    pause(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/pause`, null);
    }

    resume(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/resume`, null);
    }

    setSpeed(value: number): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/speed`, null, {
            params: { value: String(value) },
        });
    }

    seek(time: string): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/seek`, null, {
            params: { time },
        });
    }

    stop(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/stop`, null);
    }

    /**
     * Fetch status once and cache it in status$.
     * Use this instead of calling getStatus directly from multiple components.
     */
    refreshStatus(): Observable<ReplayStatus> {
        return this.http
            .get<ReplayStatus>(`${this.baseUrl}/status`)
            .pipe(tap(s => this.status$.next(s)));
    }

    /**
     * Start a reference-counted 1s poll. Only one HTTP call fires per second
     * regardless of how many components call this.
     * The poll auto-stops when the backend reports !loaded or neither playing
     * nor paused (i.e. session ended or stopped).
     */
    ensurePolling(): void {
        this.subscribers++;
        if (this.pollSub) return;
        this.pollSub = interval(1000).subscribe(() => {
            this.refreshStatus().subscribe({
                next: s => {
                    if (!s.loaded || (!s.playing && !s.paused)) {
                        this.stopPolling(true);
                    }
                },
                error: () => { /* transient */ },
            });
        });
    }

    /** Release one reference. When count hits zero the poll stops. */
    releasePolling(): void {
        if (this.subscribers > 0) this.subscribers--;
        if (this.subscribers === 0) this.stopPolling(false);
    }

    private stopPolling(resetRefs: boolean): void {
        this.pollSub?.unsubscribe();
        this.pollSub = null;
        if (resetRefs) this.subscribers = 0;
    }

    ngOnDestroy(): void {
        this.stopPolling(true);
    }
}
