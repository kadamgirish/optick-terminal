import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subject, takeUntil } from 'rxjs';
import { Toast, ToastService } from '../../services/toast.service';

@Component({
    selector: 'app-toast-container',
    standalone: true,
    imports: [CommonModule],
    template: `
    <div class="toast-container">
      @for (t of toasts; track t.id) {
        <div class="toast" [class.error]="t.kind==='error'" [class.success]="t.kind==='success'"
             [class.warn]="t.kind==='warn'">
          {{ t.message }}
        </div>
      }
    </div>
  `,
    styles: [`
    .toast-container {
      position: fixed;
      top: 1rem;
      right: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      z-index: 9999;
      max-width: 400px;
    }
    .toast {
      background: #24292f;
      color: #fff;
      padding: 0.6rem 0.9rem;
      border-radius: 6px;
      font-size: 0.85rem;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      animation: slide-in 0.2s ease-out;
    }
    .toast.error { background: #cf222e; }
    .toast.success { background: #1a7f37; }
    .toast.warn { background: #bf8700; }
    @keyframes slide-in {
      from { transform: translateX(20px); opacity: 0; }
      to { transform: translateX(0); opacity: 1; }
    }
  `],
})
export class ToastContainerComponent implements OnInit, OnDestroy {
    toasts: Toast[] = [];
    private destroy$ = new Subject<void>();

    constructor(private toast: ToastService) { }

    ngOnInit(): void {
        this.toast.toasts$.pipe(takeUntil(this.destroy$)).subscribe(t => {
            this.toasts = [...this.toasts, t];
            setTimeout(() => {
                this.toasts = this.toasts.filter(x => x.id !== t.id);
            }, 4000);
        });
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }
}
