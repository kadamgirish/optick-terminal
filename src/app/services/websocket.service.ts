import { Injectable, OnDestroy } from '@angular/core';
import { RxStomp, RxStompConfig } from '@stomp/rx-stomp';
import { Observable, Subject, map, groupBy, mergeMap, throttleTime } from 'rxjs';
import { TickData } from '../models/tick-data.model';
import { environment } from '../../environments/environment';
import SockJS from 'sockjs-client';

@Injectable({ providedIn: 'root' })
export class WebSocketService implements OnDestroy {
    private rxStomp: RxStomp;
    private connectionStatus$ = new Subject<boolean>();

    constructor() {
        this.rxStomp = new RxStomp();
        this.configure();
    }

    private configure(): void {
        const config: RxStompConfig = {
            webSocketFactory: () => new SockJS(environment.sockJsUrl) as any,
            heartbeatIncoming: 0,
            heartbeatOutgoing: 20000,
            reconnectDelay: 5000,
            debug: (_msg: string) => { },
        };
        this.rxStomp.configure(config);
        this.rxStomp.activate();

        this.rxStomp.connected$.subscribe(() => {
            this.connectionStatus$.next(true);
        });
        this.rxStomp.stompErrors$.subscribe((err) => {
            console.error('[WebSocket] STOMP error:', err);
            this.connectionStatus$.next(false);
        });
    }

    get connected$(): Observable<boolean> {
        return this.connectionStatus$.asObservable();
    }

    get isConnected(): boolean {
        return this.rxStomp.connected();
    }

    /**
     * Subscribe to a STOMP topic and throttle by securityId at 300ms.
     */
    watchThrottled(topic: string): Observable<TickData> {
        return this.rxStomp.watch(topic).pipe(
            map(msg => {
                const tick = JSON.parse(msg.body) as TickData;
                return tick;
            }),
            groupBy(tick => tick.securityId),
            mergeMap(group$ => group$.pipe(throttleTime(300)))
        );
    }

    /**
     * Raw subscription without throttling.
     */
    watch(topic: string): Observable<TickData> {
        return this.rxStomp.watch(topic).pipe(
            map(msg => JSON.parse(msg.body) as TickData)
        );
    }

    deactivate(): void {
        this.rxStomp.deactivate();
    }

    ngOnDestroy(): void {
        this.deactivate();
    }
}
