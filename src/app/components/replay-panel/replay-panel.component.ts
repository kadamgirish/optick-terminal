import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { FeedModeService } from '../../services/feed-mode.service';
import { ReplayService } from '../../services/replay.service';
import { ToastService } from '../../services/toast.service';
import {
    DatasetSummary,
    ReplayLoadResponse,
    ReplayStatus,
} from '../../models/tick-data.model';

@Component({
    selector: 'app-replay-panel',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './replay-panel.component.html',
    styleUrls: ['./replay-panel.component.scss'],
})
export class ReplayPanelComponent implements OnInit, OnDestroy {
    datasets: DatasetSummary[] = [];
    selectedSessionId = '';
    loadedInfo: ReplayLoadResponse | null = null;
    status: ReplayStatus | null = null;
    indices = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY'];
    subscribedIndices: string[] = [];
    selectedIndex = 'NIFTY';
    speedInput = 1;
    speedPresets = [0.5, 1, 2, 5, 10, 100];
    seekValue = '';
    loading = false;

    private destroy$ = new Subject<void>();
    private polling = false;

    constructor(
        private replay: ReplayService,
        private api: ApiService,
        private feedMode: FeedModeService,
        private toast: ToastService,
    ) { }

    ngOnInit(): void {
        this.loadDatasets();

        // Subscribe to the shared status stream — no extra HTTP call.
        this.replay.status$
            .pipe(takeUntil(this.destroy$))
            .subscribe(st => {
                this.status = st;
                if (st?.loaded && !this.loadedInfo) {
                    this.loadedInfo = {
                        sessionId: st.sessionId ?? '',
                        totalFrames: st.totalFrames,
                        sessionStart: st.sessionStart ?? '',
                        durationSeconds: 0,
                    };
                    this.selectedSessionId = st.sessionId ?? this.selectedSessionId;
                    this.speedInput = st.speed || 1;
                    if (!this.seekValue) this.seekValue = this.toLocalInput(st.sessionStart);
                    this.refreshSubscribedGroups();
                    this.ensurePolling();
                }
            });

        // If status$ has nothing yet (cold start in REPLAY panel), fetch once.
        if (!this.replay.status$.value) {
            this.replay.refreshStatus().subscribe({
                next: st => {
                    if (st.loaded) {
                        this.feedMode.setMode('REPLAY');
                    }
                },
                error: () => { /* ignore */ },
            });
        }

        this.api.subscribedIndices$
            .pipe(takeUntil(this.destroy$))
            .subscribe(list => (this.subscribedIndices = list));

        this.feedMode.mode$
            .pipe(takeUntil(this.destroy$))
            .subscribe(mode => {
                if (mode !== 'REPLAY') {
                    this.stopPolling();
                }
            });
    }

    ngOnDestroy(): void {
        this.stopPolling();
        this.destroy$.next();
        this.destroy$.complete();
    }

    // ---- dataset & load ----
    loadDatasets(): void {
        this.replay.getDatasets().subscribe({
            next: d => {
                this.datasets = d;
                if (!this.selectedSessionId && d.length) {
                    this.selectedSessionId = d[0].sessionId;
                }
            },
            error: err => this.toast.error(this.errMsg(err, 'Failed to load datasets')),
        });
    }

    onLoad(): void {
        if (!this.selectedSessionId) return;
        this.loading = true;
        this.replay.load(this.selectedSessionId).subscribe({
            next: info => {
                this.loadedInfo = info;
                this.feedMode.setMode('REPLAY');
                this.seekValue = this.toLocalInput(info.sessionStart);
                this.toast.success(`Loaded ${info.sessionId} (${info.totalFrames} frames)`);
                this.loading = false;
                // Single call to warm the cache; ensurePolling fires next poll at +1s.
                this.replay.refreshStatus().subscribe();
                this.ensurePolling();
            },
            error: err => {
                this.toast.error(this.errMsg(err, 'Load failed'));
                this.loading = false;
            },
        });
    }

    // ---- subscribe (reuse live API) ----
    onSubscribeIndex(): void {
        if (!this.selectedIndex) return;
        if (this.subscribedIndices.includes(this.selectedIndex)) return;
        this.api.subscribe(this.selectedIndex).subscribe({
            next: () => {
                const list = [...this.subscribedIndices, this.selectedIndex];
                this.api.subscribedIndices$.next(list);
                this.toast.success(`Subscribed ${this.selectedIndex}`);
            },
            error: err => this.toast.error(this.errMsg(err, 'Subscribe failed')),
        });
    }

    onUnsubscribeIndex(sym: string): void {
        this.api.unsubscribe(sym).subscribe({
            next: () => {
                const list = this.subscribedIndices.filter(s => s !== sym);
                this.api.subscribedIndices$.next(list);
                this.api.emitValidSecurityIds();
            },
            error: err => this.toast.error(this.errMsg(err, 'Unsubscribe failed')),
        });
    }

    // ---- playback ----
    onStart(): void {
        this.replay.start().subscribe({
            next: r => {
                this.toast.success(r.message || 'Started');
                this.ensurePolling();
            },
            error: err => this.toast.error(this.errMsg(err, 'Start failed')),
        });
    }

    onPause(): void {
        this.replay.pause().subscribe({
            next: r => this.toast.show(r.message || 'Paused', 'info'),
            error: err => this.toast.error(this.errMsg(err, 'Pause failed')),
        });
    }

    onResume(): void {
        this.replay.resume().subscribe({
            next: r => {
                this.toast.show(r.message || 'Resumed', 'info');
                this.ensurePolling();
            },
            error: err => this.toast.error(this.errMsg(err, 'Resume failed')),
        });
    }

    onStop(): void {
        this.replay.stop().subscribe({
            next: r => {
                this.toast.show(r.message || 'Stopped', 'info');
                this.loadedInfo = null;
                this.status = null;
                this.stopPolling();
                this.replay.status$.next(null);
                this.api.emitClearAll();
                this.api.subscribedIndices$.next([]);
                this.feedMode.setMode('NONE');
            },
            error: err => this.toast.error(this.errMsg(err, 'Stop failed')),
        });
    }

    onSpeedPreset(val: number): void {
        this.speedInput = val;
        this.applySpeed();
    }

    applySpeed(): void {
        const v = Number(this.speedInput);
        if (!v || v <= 0) {
            this.toast.error('Speed must be a positive number');
            return;
        }
        this.replay.setSpeed(v).subscribe({
            next: () => this.toast.show(`Speed ${v}×`, 'info'),
            error: err => this.toast.error(this.errMsg(err, 'Speed change failed')),
        });
    }

    onSeek(): void {
        if (!this.seekValue) return;
        const iso = this.localInputToIstIso(this.seekValue);
        this.replay.seek(iso).subscribe({
            next: r => this.toast.show(r.message || `Seeked to ${iso}`, 'info'),
            error: err => this.toast.error(this.errMsg(err, 'Seek failed')),
        });
    }

    onJumpTo(hour: number, minute = 0): void {
        if (!this.loadedInfo?.sessionStart) return;
        const datePart = this.loadedInfo.sessionStart.substring(0, 10);
        const hh = String(hour).padStart(2, '0');
        const mm = String(minute).padStart(2, '0');
        this.seekValue = `${datePart}T${hh}:${mm}`;
        this.onSeek();
    }

    // ---- polling lifecycle (ref-counted in ReplayService) ----
    private ensurePolling(): void {
        if (this.polling) return;
        this.polling = true;
        this.replay.ensurePolling();
    }

    private stopPolling(): void {
        if (!this.polling) return;
        this.polling = false;
        this.replay.releasePolling();
    }

    // Rebuild subscription chips after a restored replay session (refresh).
    private refreshSubscribedGroups(): void {
        this.api.getSubscribedGroups().subscribe({
            next: groups => {
                if (groups && groups.length) {
                    this.api.subscribedIndices$.next(groups);
                }
            },
            error: () => { /* ignore */ },
        });
    }

    // ---- helpers ----
    private errMsg(err: any, fallback: string): string {
        return err?.error?.message || err?.message || fallback;
    }

    private toLocalInput(iso: string | null): string {
        if (!iso) return '';
        const m = iso.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
        return m ? `${m[1]}T${m[2]}` : '';
    }

    private localInputToIstIso(v: string): string {
        const withSec = v.length === 16 ? `${v}:00` : v;
        return `${withSec}+05:30`;
    }

    get canPlayback(): boolean {
        return !!this.loadedInfo && this.status?.loaded === true;
    }

    formatTime(iso: string | null): string {
        if (!iso) return '—';
        const m = iso.match(/T(\d{2}:\d{2}:\d{2})/);
        return m ? m[1] : iso;
    }

    datasetLabel(d: DatasetSummary): string {
        return `${d.sessionId} • ${d.basketPreset} • ${d.instrumentCount} instruments • ${d.durationSeconds}s`;
    }

    isIndexSubscribed(sym: string): boolean {
        return this.subscribedIndices.includes(sym);
    }
}
