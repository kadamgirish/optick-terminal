import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { WebSocketService } from '../../services/websocket.service';
import { FeedModeService } from '../../services/feed-mode.service';
import { ToastService } from '../../services/toast.service';
import { FeedSource } from '../../models/tick-data.model';

@Component({
    selector: 'app-header-bar',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './header-bar.component.html',
    styleUrls: ['./header-bar.component.scss'],
})
export class HeaderBarComponent implements OnInit, OnDestroy {
    indices = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY'];
    selectedIndex = 'NIFTY';
    connected = false;
    subscribedCount = 0;
    subscribing = false;
    subscribedIndices: string[] = [];
    message = '';
    mode: FeedSource = 'NONE';

    private destroy$ = new Subject<void>();

    constructor(
        private apiService: ApiService,
        private wsService: WebSocketService,
        private feedMode: FeedModeService,
        private toast: ToastService,
    ) { }

    ngOnInit(): void {
        this.wsService.connected$.pipe(takeUntil(this.destroy$)).subscribe(c => {
            this.connected = c;
        });
        this.feedMode.mode$.pipe(takeUntil(this.destroy$)).subscribe(m => (this.mode = m));
        this.apiService.subscribedIndices$
            .pipe(takeUntil(this.destroy$))
            .subscribe(list => (this.subscribedIndices = list));
        this.pollStatus();
    }

    get isReplay(): boolean { return this.mode === 'REPLAY'; }

    pollStatus(): void {
        this.apiService.getWsStatus().subscribe({
            next: status => {
                this.connected = status.connected;
                this.subscribedCount = status.subscribedInstruments?.length ?? 0;
            },
            error: () => {
                this.connected = false;
            },
        });
    }

    isAlreadySubscribed(): boolean {
        return this.subscribedIndices.includes(this.selectedIndex);
    }

    onSubscribe(): void {
        if (this.isAlreadySubscribed()) return;
        this.subscribing = true;
        this.message = '';
        this.apiService.subscribe(this.selectedIndex).subscribe({
            next: res => {
                this.message = res.message;
                this.subscribing = false;
                this.subscribedIndices = [...this.subscribedIndices, this.selectedIndex];
                this.apiService.subscribedIndices$.next(this.subscribedIndices);
                if (this.mode === 'NONE') this.feedMode.setMode('LIVE');
                this.pollStatus();
            },
            error: err => {
                console.error('[HeaderBar] Subscribe error:', err);
                const msg = err.error?.message || 'Subscribe failed';
                this.message = msg;
                this.toast.error(msg);
                this.subscribing = false;
            },
        });
    }

    onUnsubscribe(symbol: string): void {
        this.message = '';
        this.apiService.unsubscribe(symbol).subscribe({
            next: res => {
                this.message = res.message;
                this.subscribedIndices = this.subscribedIndices.filter(s => s !== symbol);
                this.apiService.subscribedIndices$.next(this.subscribedIndices);
                this.apiService.emitValidSecurityIds();
                this.pollStatus();
            },
            error: err => {
                console.error('[HeaderBar] Unsubscribe error:', err);
                this.message = err.error?.message || 'Unsubscribe failed';
            },
        });
    }

    onDisconnect(): void {
        this.apiService.disconnect().subscribe({
            next: res => {
                this.message = res.message;
                this.connected = false;
                this.subscribedCount = 0;
                this.subscribedIndices = [];
                this.apiService.subscribedIndices$.next([]);
                this.apiService.emitClearAll();
                this.feedMode.setMode('NONE');
            },
            error: err => {
                console.error('[HeaderBar] Disconnect error:', err);
                this.message = err.error?.message || 'Disconnect failed';
            },
        });
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }
}
