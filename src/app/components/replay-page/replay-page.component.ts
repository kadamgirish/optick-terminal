import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import {
    ReplayIndexEntry,
    ReplayManifest,
    ReplaySessionSummary,
    ReplayState,
    ReplayStatus,
} from '../../models/replay.model';

/**
 * Replay control panel. Mirrors live behaviour: after start it pushes the
 * recorded basket's parent indices into {@code apiService.subscribedIndices$}
 * exactly like the live header-bar does after a successful subscribe HTTP
 * call. The existing dashboard widgets (stocks-table / spot-index /
 * options-chain / futures-widget) react to that BehaviorSubject and render
 * replay ticks the same as live ticks.
 *
 * <p>Status updates are event-driven only — no polling. The component does
 * NOT auto-stop on destroy, so playback continues if the panel is hidden.
 */
@Component({
    selector: 'app-replay-page',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './replay-page.component.html',
    styleUrls: ['./replay-page.component.scss'],
})
export class ReplayPageComponent implements OnInit {
    expanded = false;

    sessions: ReplaySessionSummary[] = [];
    selectedSessionId = '';
    indices: ReplayIndexEntry[] = [];
    /** Empty string means “All indices” — same semantics as omitting the param. */
    selectedIndex = '';
    speed = 30;

    state: ReplayState = 'IDLE';
    activeSessionId: string | null = null;
    activeIndexFilter: string | null = null;
    framesPushed = 0;
    currentTimestampNanos = 0;
    busy = false;
    message = '';
    messageKind: 'ok' | 'err' | '' = '';

    constructor(private apiService: ApiService) { }

    ngOnInit(): void {
        // Restore status on mount (e.g. user navigated back to a still-playing replay).
        this.refreshStatus();
        this.loadSessions();
    }

    toggle(): void {
        this.expanded = !this.expanded;
        if (this.expanded && this.sessions.length === 0) {
            this.loadSessions();
        }
    }

    loadSessions(): void {
        this.apiService.listReplaySessions().subscribe({
            next: list => {
                this.sessions = list ?? [];
                if (!this.selectedSessionId && this.sessions.length > 0) {
                    this.selectedSessionId = this.sessions[0].sessionId;
                }
                if (this.selectedSessionId) {
                    this.loadIndices();
                }
            },
            error: err => this.flash(err?.error?.message || 'Failed to load sessions', 'err'),
        });
    }

    onSessionChange(): void {
        this.selectedIndex = '';
        this.indices = [];
        if (this.selectedSessionId) {
            this.loadIndices();
        }
    }

    private loadIndices(): void {
        this.apiService.listReplayIndices(this.selectedSessionId).subscribe({
            next: list => { this.indices = list ?? []; },
            error: () => { this.indices = []; },
        });
    }

    onStart(): void {
        if (!this.selectedSessionId || this.busy) return;
        this.busy = true;
        const chosenIndex = this.selectedIndex || undefined;
        this.apiService.startReplay(this.selectedSessionId, this.speed, chosenIndex).subscribe({
            next: () => {
                if (chosenIndex) {
                    // Single-index replay — only push that one so dashboard widgets
                    // register exactly the same scope the backend is feeding.
                    this.apiService.subscribedIndices$.next([chosenIndex]);
                } else {
                    // “All” — fall back to the basketPreset-derived parent list.
                    this.apiService.getReplayManifest(this.selectedSessionId).subscribe({
                        next: m => this.pushSubscribedIndices(m),
                        error: () => { /* manifest fetch is best-effort */ },
                    });
                }
                this.refreshStatus();
                this.flash('Replay started', 'ok');
                this.busy = false;
            },
            error: err => {
                this.flash(err?.error?.message || 'Start failed', 'err');
                this.busy = false;
            },
        });
    }

    onPause(): void {
        this.busy = true;
        this.apiService.pauseReplay().subscribe({
            next: () => { this.refreshStatus(); this.flash('Paused', 'ok'); this.busy = false; },
            error: err => { this.flash(err?.error?.message || 'Pause failed', 'err'); this.busy = false; },
        });
    }

    onResume(): void {
        this.busy = true;
        this.apiService.resumeReplay().subscribe({
            next: () => { this.refreshStatus(); this.flash('Resumed', 'ok'); this.busy = false; },
            error: err => { this.flash(err?.error?.message || 'Resume failed', 'err'); this.busy = false; },
        });
    }

    onStop(): void {
        this.busy = true;
        this.apiService.stopReplay().subscribe({
            next: () => {
                this.refreshStatus();
                // Mirror live disconnect: clear the BehaviorSubject so dashboard
                // widgets unregister their indices.
                this.apiService.subscribedIndices$.next([]);
                this.apiService.emitClearAll();
                this.flash('Stopped', 'ok');
                this.busy = false;
            },
            error: err => { this.flash(err?.error?.message || 'Stop failed', 'err'); this.busy = false; },
        });
    }

    onRefreshStatus(): void {
        this.refreshStatus();
    }

    private refreshStatus(): void {
        this.apiService.getReplayStatus().subscribe({
            next: (s: ReplayStatus) => {
                this.state = s.state;
                this.activeSessionId = s.sessionId;
                this.activeIndexFilter = s.indexFilter ?? null;
                this.framesPushed = s.framesPushed ?? 0;
                this.currentTimestampNanos = s.currentTimestampNanos ?? 0;
            },
            error: () => { /* swallow — status check is best-effort */ },
        });
    }

    private pushSubscribedIndices(manifest: ReplayManifest): void {
        const parents = this.deriveParents(manifest?.basketPreset);
        if (parents.length > 0) {
            this.apiService.subscribedIndices$.next(parents);
        }
    }

    /** "BANKNIFTY_FULL+NIFTY50_FULL" → ["BANKNIFTY", "NIFTY"] */
    private deriveParents(preset: string | undefined): string[] {
        if (!preset) return [];
        const seen = new Set<string>();
        const out: string[] = [];
        for (const tok of preset.split('+')) {
            let t = tok.trim().toUpperCase();
            t = t.replace(/_(FULL|QUOTE|TICKER)$/i, '');
            if (t === 'NIFTY50') t = 'NIFTY';
            if (t && !seen.has(t)) { seen.add(t); out.push(t); }
        }
        return out;
    }

    private flash(msg: string, kind: 'ok' | 'err'): void {
        this.message = msg;
        this.messageKind = kind;
    }

    // ── view helpers ─────────────────────────────────────────────────────

    get isPlaying(): boolean { return this.state === 'PLAYING'; }
    get isPaused(): boolean { return this.state === 'PAUSED'; }
    get isActive(): boolean { return this.isPlaying || this.isPaused; }

    formatBytes(b: number): string {
        if (!b) return '0';
        if (b > 1_073_741_824) return (b / 1_073_741_824).toFixed(1) + ' GB';
        if (b > 1_048_576) return (b / 1_048_576).toFixed(1) + ' MB';
        if (b > 1024) return (b / 1024).toFixed(1) + ' KB';
        return b + ' B';
    }

    formatTimestamp(ns: number): string {
        if (!ns) return '–';
        const ms = Math.floor(ns / 1_000_000);
        return new Date(ms).toLocaleTimeString('en-IN', { hour12: false });
    }
}
