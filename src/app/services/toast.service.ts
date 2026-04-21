import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

export type ToastKind = 'info' | 'success' | 'error' | 'warn';

export interface Toast {
    id: number;
    kind: ToastKind;
    message: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
    readonly toasts$ = new Subject<Toast>();
    private seq = 0;

    show(message: string, kind: ToastKind = 'info'): void {
        this.toasts$.next({ id: ++this.seq, kind, message });
    }

    error(message: string): void {
        this.show(message, 'error');
    }

    success(message: string): void {
        this.show(message, 'success');
    }
}
