import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { FeedSource } from '../models/tick-data.model';

@Injectable({ providedIn: 'root' })
export class FeedModeService {
    readonly mode$ = new BehaviorSubject<FeedSource>('NONE');

    get mode(): FeedSource {
        return this.mode$.value;
    }

    setMode(mode: FeedSource): void {
        if (this.mode$.value !== mode) {
            this.mode$.next(mode);
        }
    }
}
