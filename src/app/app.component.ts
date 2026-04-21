import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subject, takeUntil } from 'rxjs';
import { HeaderBarComponent } from './components/header-bar/header-bar.component';
import { SpotIndexComponent } from './components/spot-index/spot-index.component';
import { OptionsChainComponent } from './components/options-chain/options-chain.component';
import { FuturesWidgetComponent } from './components/futures-widget/futures-widget.component';
import { StocksTableComponent } from './components/stocks-table/stocks-table.component';
import { ReplayPanelComponent } from './components/replay-panel/replay-panel.component';
import { ToastContainerComponent } from './components/toast-container/toast-container.component';
import { WebSocketService } from './services/websocket.service';
import { ApiService } from './services/api.service';
import { FeedModeService } from './services/feed-mode.service';
import { ReplayService } from './services/replay.service';
import { ToastService } from './services/toast.service';
import { FeedSource, TickData } from './models/tick-data.model';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    HeaderBarComponent,
    SpotIndexComponent,
    OptionsChainComponent,
    FuturesWidgetComponent,
    StocksTableComponent,
    ReplayPanelComponent,
    ToastContainerComponent,
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent implements OnInit, OnDestroy {
  spotLtp = 0;
  mode: FeedSource = 'NONE';
  private destroy$ = new Subject<void>();

  constructor(
    private wsService: WebSocketService,
    private apiService: ApiService,
    private feedMode: FeedModeService,
    private replay: ReplayService,
    private toast: ToastService,
  ) { }

  ngOnInit(): void {
    this.wsService.watchThrottled('/topic/ticks/index')
      .pipe(takeUntil(this.destroy$))
      .subscribe((tick: TickData) => {
        this.spotLtp = tick.ltp;
      });

    this.apiService.validSecurityIds$
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.spotLtp = 0;
      });

    this.feedMode.mode$
      .pipe(takeUntil(this.destroy$))
      .subscribe(m => (this.mode = m));

    // Restore mode on page load: check backend state.
    this.apiService.getWsStatus().subscribe({
      next: st => {
        if (st.connected) {
          this.feedMode.setMode('LIVE');
          return;
        }
        this.replay.getStatus().subscribe({
          next: rs => {
            if (rs.loaded) this.feedMode.setMode('REPLAY');
          },
          error: () => { /* ignore */ },
        });
      },
      error: () => { /* backend unreachable */ },
    });
  }

  onSelectLive(): void {
    if (this.mode === 'REPLAY') {
      this.replay.getStatus().subscribe(rs => {
        if (rs.loaded) {
          this.toast.error('Stop the current replay session before switching to Live');
          return;
        }
        this.feedMode.setMode('LIVE');
      });
      return;
    }
    this.feedMode.setMode('LIVE');
  }

  onSelectReplay(): void {
    if (this.mode === 'LIVE') {
      this.apiService.disconnect().subscribe({
        next: () => {
          this.apiService.subscribedIndices$.next([]);
          this.apiService.emitClearAll();
          this.feedMode.setMode('REPLAY');
        },
        error: err => {
          this.feedMode.setMode('REPLAY');
          const msg = err?.error?.message;
          if (msg) this.toast.error(msg);
        },
      });
      return;
    }
    this.feedMode.setMode('REPLAY');
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
