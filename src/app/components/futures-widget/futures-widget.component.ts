import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { Subject, takeUntil } from 'rxjs';
import { TickData } from '../../models/tick-data.model';
import { WebSocketService } from '../../services/websocket.service';
import { ApiService } from '../../services/api.service';

@Component({
    selector: 'app-futures-widget',
    standalone: true,
    imports: [CommonModule, DecimalPipe],
    templateUrl: './futures-widget.component.html',
    styleUrls: ['./futures-widget.component.scss'],
})
export class FuturesWidgetComponent implements OnInit, OnDestroy {
    ticksBySymbol = new Map<string, TickData[]>();
    private tickMapBySymbol = new Map<string, Map<string, TickData>>();
    private currentIndices: string[] = [];
    private destroy$ = new Subject<void>();

    constructor(private wsService: WebSocketService, private apiService: ApiService) { }

    get symbols(): string[] {
        return Array.from(this.ticksBySymbol.keys());
    }

    ngOnInit(): void {
        this.wsService.watchThrottled('/topic/ticks/futures')
            .pipe(takeUntil(this.destroy$))
            .subscribe(tick => {
                const sym = tick.symbol;
                if (!this.tickMapBySymbol.has(sym)) {
                    this.tickMapBySymbol.set(sym, new Map());
                }
                this.tickMapBySymbol.get(sym)!.set(String(tick.securityId), tick);
                this.ticksBySymbol = new Map(this.ticksBySymbol);
                this.ticksBySymbol.set(sym, Array.from(this.tickMapBySymbol.get(sym)!.values()));
            });

        this.apiService.validSecurityIds$
            .pipe(takeUntil(this.destroy$))
            .subscribe(() => {
                this.tickMapBySymbol.clear();
                this.ticksBySymbol = new Map();
            });

        this.apiService.subscribedIndices$
            .pipe(takeUntil(this.destroy$))
            .subscribe(indices => {
                const removed = this.currentIndices.filter(i => !indices.includes(i));
                this.currentIndices = [...indices];
                for (const sym of removed) {
                    this.tickMapBySymbol.delete(sym);
                    this.ticksBySymbol.delete(sym);
                    this.ticksBySymbol = new Map(this.ticksBySymbol);
                }
            });
    }

    getTicks(symbol: string): TickData[] {
        return this.ticksBySymbol.get(symbol) || [];
    }

    getChange(tick: TickData): number {
        return tick.ltp - tick.close;
    }

    getChangePercent(tick: TickData): number {
        if (tick.close === 0) return 0;
        return ((tick.ltp - tick.close) / tick.close) * 100;
    }

    isPositive(tick: TickData): boolean {
        return tick.ltp >= tick.close;
    }

    getOiChange(tick: TickData): number {
        if (tick.oiChange != null && tick.oiChange !== 0) return tick.oiChange;
        if (tick.prevDayOi != null && tick.prevDayOi > 0) return tick.oi - tick.prevDayOi;
        return 0;
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }
}
