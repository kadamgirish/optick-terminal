import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
    ApiResponse,
    DatasetSummary,
    ReplayLoadResponse,
    ReplayStatus,
} from '../models/tick-data.model';

@Injectable({ providedIn: 'root' })
export class ReplayService {
    private baseUrl = `${environment.apiUrl}/api/replay`;

    constructor(private http: HttpClient) { }

    getDatasets(): Observable<DatasetSummary[]> {
        return this.http.get<DatasetSummary[]>(`${this.baseUrl}/datasets`);
    }

    load(sessionId: string): Observable<ReplayLoadResponse> {
        return this.http.post<ReplayLoadResponse>(`${this.baseUrl}/load`, null, {
            params: { sessionId },
        });
    }

    start(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/start`, null);
    }

    pause(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/pause`, null);
    }

    resume(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/resume`, null);
    }

    setSpeed(value: number): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/speed`, null, {
            params: { value: String(value) },
        });
    }

    seek(time: string): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/seek`, null, {
            params: { time },
        });
    }

    stop(): Observable<ApiResponse> {
        return this.http.post<ApiResponse>(`${this.baseUrl}/stop`, null);
    }

    getStatus(): Observable<ReplayStatus> {
        return this.http.get<ReplayStatus>(`${this.baseUrl}/status`);
    }
}
