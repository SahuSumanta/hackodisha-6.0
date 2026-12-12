import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE } from './config';

export interface UploadResult { datasetId: string; columns: string[]; rowCount: number }
export interface RunResult { runId: string | null; estimatedMinutes?: number; estimatedCredits?: number }
export interface StatusDto { state: 'pending' | 'awaiting_input' | 'running' | 'succeeded' | 'failed'; percent: number | null; processedRows: number | null; totalRows: number | null; rowCount?: number | null; message?: string }
export interface Quality { scoreBefore: number; scoreAfter: number; gradeBefore: string; gradeAfter: string; improvementPercent: number; percentileAfter: number | null }
export interface EvaluationDto { status: 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped'; quality: Quality | null }

export function errorMessage(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    const msg = (e.error as { error?: string } | null)?.error;
    if (msg) return msg;
    if (e.status === 0) return 'Could not reach the TuneKit server. Is it running?';
  }
  return 'Something went wrong. Please try again.';
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  upload(file: File): Promise<UploadResult> {
    const fd = new FormData();
    fd.append('file', file);
    return firstValueFrom(this.http.post<UploadResult>(`${API_BASE}/datasets`, fd));
  }
  run(id: string, mapping: { prompt: string; completion?: string }): Promise<RunResult> {
    return firstValueFrom(this.http.post<RunResult>(`${API_BASE}/datasets/${id}/run`, mapping));
  }
  status(id: string): Promise<StatusDto> {
    return firstValueFrom(this.http.get<StatusDto>(`${API_BASE}/datasets/${id}/status`));
  }
  evaluation(id: string): Promise<EvaluationDto> {
    return firstValueFrom(this.http.get<EvaluationDto>(`${API_BASE}/datasets/${id}/evaluation`));
  }
  downloadText(id: string): Promise<string> {
    return firstValueFrom(this.http.get(`${API_BASE}/datasets/${id}/download?format=jsonl`, { responseType: 'text' }));
  }
  downloadUrl(id: string): string {
    return `${API_BASE}/datasets/${id}/download?format=jsonl`;
  }
}
