import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { Subject, takeUntil } from 'rxjs';
import { TickData } from '../../models/tick-data.model';
import { WebSocketService } from '../../services/websocket.service';
import { ApiService } from '../../services/api.service';

interface OptionRow {
    strikePrice: number;
    ce?: TickData;
    pe?: TickData;
    cePrevLtp?: number;
    pePrevLtp?: number;
    ceFlash?: 'flash-green' | 'flash-red' | '';
    peFlash?: 'flash-green' | 'flash-red' | '';
}

@Component({
    selector: 'app-options-chain',
    standalone: true,
    imports: [CommonModule, DecimalPipe],
    templateUrl: './options-chain.component.html',
    styleUrls: ['./options-chain.component.scss'],
})
export class OptionsChainComponent implements OnInit, OnDestroy {
    @Input() spotLtp = 0;
    rowsBySymbol = new Map<string, OptionRow[]>();
    private rowMapBySymbol = new Map<string, Map<number, OptionRow>>();
    private currentIndices: string[] = [];
    private destroy$ = new Subject<void>();

    constructor(private wsService: WebSocketService, private apiService: ApiService) { }

    get symbols(): string[] {
        return Array.from(this.rowsBySymbol.keys());
    }

    ngOnInit(): void {
        this.wsService.watchThrottled('/topic/ticks/options')
            .pipe(takeUntil(this.destroy$))
            .subscribe(tick => {
                this.processTick(tick);
            });

        this.apiService.validSecurityIds$
            .pipe(takeUntil(this.destroy$))
            .subscribe(() => {
                this.rowMapBySymbol.clear();
                this.rowsBySymbol = new Map();
            });

        this.apiService.subscribedIndices$
            .pipe(takeUntil(this.destroy$))
            .subscribe(indices => {
                const removed = this.currentIndices.filter(i => !indices.includes(i));
                this.currentIndices = [...indices];
                for (const sym of removed) {
                    this.rowMapBySymbol.delete(sym);
                    this.rowsBySymbol.delete(sym);
                    this.rowsBySymbol = new Map(this.rowsBySymbol);
                }
            });
    }

    private processTick(tick: TickData): void {
        const strike = parseFloat(tick.strikePrice);
        if (isNaN(strike)) return;

        const sym = tick.symbol;
        if (!this.rowMapBySymbol.has(sym)) {
            this.rowMapBySymbol.set(sym, new Map());
        }
        const rowMap = this.rowMapBySymbol.get(sym)!;

        let row = rowMap.get(strike);
        if (!row) {
            row = { strikePrice: strike, ceFlash: '', peFlash: '' };
            rowMap.set(strike, row);
        }

        if (tick.optionType === 'CE') {
            const prevLtp = row.ce?.ltp;
            row.ce = tick;
            if (prevLtp !== undefined && prevLtp !== tick.ltp) {
                row.ceFlash = tick.ltp > prevLtp ? 'flash-green' : 'flash-red';
                setTimeout(() => { if (row) row.ceFlash = ''; }, 400);
            }
            row.cePrevLtp = prevLtp;
        } else if (tick.optionType === 'PE') {
            const prevLtp = row.pe?.ltp;
            row.pe = tick;
            if (prevLtp !== undefined && prevLtp !== tick.ltp) {
                row.peFlash = tick.ltp > prevLtp ? 'flash-green' : 'flash-red';
                setTimeout(() => { if (row) row.peFlash = ''; }, 400);
            }
            row.pePrevLtp = prevLtp;
        }

        this.rebuildRows(tick.symbol);
    }

    private rebuildRows(symbol: string): void {
        const rowMap = this.rowMapBySymbol.get(symbol);
        if (!rowMap) return;
        const sorted = Array.from(rowMap.values())
            .sort((a, b) => a.strikePrice - b.strikePrice);
        this.rowsBySymbol = new Map(this.rowsBySymbol);
        this.rowsBySymbol.set(symbol, sorted);
    }

    getRows(symbol: string): OptionRow[] {
        return this.rowsBySymbol.get(symbol) || [];
    }

    isAtm(row: OptionRow, rows: OptionRow[]): boolean {
        if (this.spotLtp === 0 || rows.length === 0) return false;
        let closest = rows[0];
        let minDiff = Math.abs(rows[0].strikePrice - this.spotLtp);
        for (const r of rows) {
            const diff = Math.abs(r.strikePrice - this.spotLtp);
            if (diff < minDiff) {
                minDiff = diff;
                closest = r;
            }
        }
        return row.strikePrice === closest.strikePrice;
    }

    getBidPrice(tick?: TickData): number {
        return tick?.depth?.[0]?.bidPrice ?? 0;
    }

    getAskPrice(tick?: TickData): number {
        return tick?.depth?.[0]?.askPrice ?? 0;
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }
}
