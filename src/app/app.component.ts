import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subject, takeUntil } from 'rxjs';
import { HeaderBarComponent } from './components/header-bar/header-bar.component';
import { SpotIndexComponent } from './components/spot-index/spot-index.component';
import { OptionsChainComponent } from './components/options-chain/options-chain.component';
import { FuturesWidgetComponent } from './components/futures-widget/futures-widget.component';
import { StocksTableComponent } from './components/stocks-table/stocks-table.component';
import { ReplayPageComponent } from './components/replay-page/replay-page.component';
import { WebSocketService } from './services/websocket.service';
import { ApiService } from './services/api.service';
import { TickData } from './models/tick-data.model';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    HeaderBarComponent,
    ReplayPageComponent,
    SpotIndexComponent,
    OptionsChainComponent,
    FuturesWidgetComponent,
    StocksTableComponent,
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent implements OnInit, OnDestroy {
  spotLtp = 0;
  private destroy$ = new Subject<void>();

  constructor(private wsService: WebSocketService, private apiService: ApiService) { }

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
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
