import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { Subject, takeUntil } from 'rxjs';
import { TickData } from '../../models/tick-data.model';
import { WebSocketService } from '../../services/websocket.service';
import { ApiService } from '../../services/api.service';

@Component({
    selector: 'app-spot-index',
    standalone: true,
    imports: [CommonModule, DecimalPipe],
    templateUrl: './spot-index.component.html',
    styleUrls: ['./spot-index.component.scss'],
})
export class SpotIndexComponent implements OnInit, OnDestroy {
    indexTicks: Map<string, TickData> = new Map();
    private currentIndices: string[] = [];
    private destroy$ = new Subject<void>();

    constructor(private wsService: WebSocketService, private apiService: ApiService) { }

    ngOnInit(): void {
        this.wsService.watchThrottled('/topic/ticks/index')
            .pipe(takeUntil(this.destroy$))
            .subscribe(tick => {
                this.indexTicks.set(tick.symbol, tick);
            });

        this.apiService.validSecurityIds$
            .pipe(takeUntil(this.destroy$))
            .subscribe(() => {
                this.indexTicks.clear();
            });

        this.apiService.subscribedIndices$
            .pipe(takeUntil(this.destroy$))
            .subscribe(indices => {
                const removed = this.currentIndices.filter(i => !indices.includes(i));
                this.currentIndices = [...indices];
                for (const sym of removed) {
                    this.indexTicks.delete(sym);
                }
            });
    }

    get ticks(): TickData[] {
        return Array.from(this.indexTicks.values());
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

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }
}
