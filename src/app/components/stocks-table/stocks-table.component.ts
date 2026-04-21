import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { Subject, takeUntil } from 'rxjs';
import { TickData } from '../../models/tick-data.model';
import { WebSocketService } from '../../services/websocket.service';
import { ApiService } from '../../services/api.service';

type SortColumn = 'symbol' | 'ltp' | 'change' | 'changePercent' | 'volume' | 'bid' | 'ask';

@Component({
    selector: 'app-stocks-table',
    standalone: true,
    imports: [CommonModule, DecimalPipe],
    templateUrl: './stocks-table.component.html',
    styleUrls: ['./stocks-table.component.scss'],
})
export class StocksTableComponent implements OnInit, OnDestroy {
    /** Sorted display list per index */
    stocksByIndex = new Map<string, TickData[]>();
    /** Row count per index — updated every time the sorted list is rebuilt */
    stockCountByIndex = new Map<string, number>();
    /** Raw tick data per index: indexName -> securityId -> TickData */
    private stockMapByIndex = new Map<string, Map<string, TickData>>();
    /**
     * securityId -> set of index names it belongs to.
     * A stock can appear in multiple indices (e.g. HDFCBANK in both NIFTY and BANKNIFTY).
     */
    private secIdToIndices = new Map<string, Set<string>>();
    /**
     * Global capture of every incoming tick regardless of whether its index mapping
     * has been established yet. Used to backfill per-index maps once the async
     * getSubscribedInstruments() call returns.
     */
    private globalStockMap = new Map<string, TickData>();
    /** Currently tracked subscribed indices */
    private currentIndices: string[] = [];

    sortColumn: SortColumn = 'symbol';
    sortAsc = true;
    private destroy$ = new Subject<void>();

    constructor(private wsService: WebSocketService, private apiService: ApiService) { }

    get indices(): string[] {
        return Array.from(this.stocksByIndex.keys());
    }

    getStocks(idxName: string): TickData[] {
        return this.stocksByIndex.get(idxName) ?? [];
    }

    ngOnInit(): void {
        // Tick stream — buffer everything in globalStockMap so ticks arriving
        // before the async registerIndex() call completes are not lost.
        this.wsService.watchThrottled('/topic/ticks/stocks')
            .pipe(takeUntil(this.destroy$))
            .subscribe(tick => {
                if (tick.type !== 'EQUITY') return;
                const secId = String(tick.securityId);
                this.globalStockMap.set(secId, tick);
                const idxNames = this.secIdToIndices.get(secId);
                if (!idxNames) return;
                for (const idxName of idxNames) {
                    const map = this.stockMapByIndex.get(idxName);
                    if (!map) continue;
                    map.set(secId, tick);
                    this.rebuildSortedForIndex(idxName);
                }
            });

        // Clear everything on disconnect / unsubscribe-all.
        this.apiService.validSecurityIds$
            .pipe(takeUntil(this.destroy$))
            .subscribe(() => {
                this.globalStockMap.clear();
                this.stocksByIndex.clear();
                this.stockMapByIndex.clear();
                this.stockCountByIndex.clear();
                this.secIdToIndices.clear();
                this.currentIndices = [];
            });

        // Page-reload restoration: ask the backend which indices are active,
        // then register each one to rebuild secIdToIndices correctly.
        this.apiService.getSubscribedGroups().subscribe({
            next: groups => {
                for (const group of groups) {
                    this.registerIndex(group);
                }
                // Sync header-bar state so subscribe buttons show correctly.
                if (groups.length > 0) {
                    this.currentIndices = [...groups];
                    this.apiService.subscribedIndices$.next(groups);
                }
            },
            error: () => { /* backend unreachable on first load — ignore */ }
        });

        // Subscribe / unsubscribe events from header-bar.
        this.apiService.subscribedIndices$
            .pipe(takeUntil(this.destroy$))
            .subscribe(indices => {
                const addedIndices = indices.filter(i => !this.currentIndices.includes(i));
                const removedIndices = this.currentIndices.filter(i => !indices.includes(i));
                this.currentIndices = [...indices];

                // Tear down tables for unsubscribed indices.
                for (const removed of removedIndices) {
                    const m = this.stockMapByIndex.get(removed);
                    if (m) {
                        for (const sid of m.keys()) {
                            const idxSet = this.secIdToIndices.get(sid);
                            if (idxSet) {
                                idxSet.delete(removed);
                                if (idxSet.size === 0) this.secIdToIndices.delete(sid);
                            }
                        }
                    }
                    this.stockMapByIndex.delete(removed);
                    this.stocksByIndex.delete(removed);
                    this.stockCountByIndex.delete(removed);
                }

                for (const added of addedIndices) {
                    this.registerIndex(added);
                }
            });
    }

    /**
     * Calls GET /subscribed-by-index/{idxName} to fetch the exact set of
     * securities for that index, registers them in secIdToIndices, and
     * backfills any ticks that already arrived in globalStockMap.
     */
    private registerIndex(idxName: string): void {
        if (this.stockMapByIndex.has(idxName)) return; // already registered
        // Create maps immediately so the template shows the section heading
        // while the HTTP call is in flight.
        this.stockMapByIndex.set(idxName, new Map());
        this.stocksByIndex.set(idxName, []);

        this.apiService.getSubscribedByIndex(idxName).subscribe(instruments => {
            // Only register EQUITY instruments — the response also contains
            // options (OPTIDX), futures (FUTIDX) and the index itself (INDEX)
            // which must never appear in the stocks table.
            const equities = instruments.filter(i => i.instrumentType === 'EQUITY');
            for (const inst of equities) {
                const id = String(inst.securityId);
                if (!this.secIdToIndices.has(id)) {
                    this.secIdToIndices.set(id, new Set());
                }
                this.secIdToIndices.get(id)!.add(idxName);
                // Backfill tick that arrived before mapping was ready.
                const buffered = this.globalStockMap.get(id);
                if (buffered) {
                    this.stockMapByIndex.get(idxName)!.set(id, buffered);
                }
            }
            this.rebuildSortedForIndex(idxName);
        });
    }

    getStockCount(idxName: string): number {
        return this.stockCountByIndex.get(idxName) ?? 0;
    }

    private rebuildSortedForIndex(idxName: string): void {
        const map = this.stockMapByIndex.get(idxName);
        if (!map) return;
        this.stocksByIndex.set(idxName, Array.from(map.values()).sort((a, b) => {
            let valA: number | string;
            let valB: number | string;
            switch (this.sortColumn) {
                case 'symbol': valA = a.symbol; valB = b.symbol; break;
                case 'ltp': valA = a.ltp; valB = b.ltp; break;
                case 'change': valA = a.ltp - a.close; valB = b.ltp - b.close; break;
                case 'changePercent':
                    valA = a.close ? (a.ltp - a.close) / a.close : 0;
                    valB = b.close ? (b.ltp - b.close) / b.close : 0;
                    break;
                case 'volume': valA = a.volume; valB = b.volume; break;
                case 'bid': valA = a.depth?.[0]?.bidPrice ?? 0; valB = b.depth?.[0]?.bidPrice ?? 0; break;
                case 'ask': valA = a.depth?.[0]?.askPrice ?? 0; valB = b.depth?.[0]?.askPrice ?? 0; break;
                default: valA = a.symbol; valB = b.symbol;
            }
            const cmp = valA < valB ? -1 : valA > valB ? 1 : 0;
            return this.sortAsc ? cmp : -cmp;
        }));
        this.stockCountByIndex.set(idxName, this.stocksByIndex.get(idxName)!.length);
    }

    sort(column: SortColumn): void {
        if (this.sortColumn === column) {
            this.sortAsc = !this.sortAsc;
        } else {
            this.sortColumn = column;
            this.sortAsc = true;
        }
        for (const idxName of this.stocksByIndex.keys()) {
            this.rebuildSortedForIndex(idxName);
        }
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

    getSortIcon(column: SortColumn): string {
        if (this.sortColumn !== column) return '⇅';
        return this.sortAsc ? '↑' : '↓';
    }

    getBidPrice(tick: TickData): number {
        return tick.depth?.[0]?.bidPrice ?? 0;
    }

    getAskPrice(tick: TickData): number {
        return tick.depth?.[0]?.askPrice ?? 0;
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }
}
