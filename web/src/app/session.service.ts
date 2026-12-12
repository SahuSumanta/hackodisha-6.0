import { Injectable } from '@angular/core';
import type { Row } from './diff';

export interface Session { datasetId: string; fileName: string; rows: Row[]; promptCol: string; completionCol: string | null; estimatedMinutes?: number; startedAt?: number }

@Injectable({ providedIn: 'root' })
export class SessionService {
  private mem = new Map<string, Session>();

  set(s: Session): void {
    this.mem.set(s.datasetId, s);
    try { sessionStorage.setItem(`tunekit:${s.datasetId}`, JSON.stringify(s)); } catch { /* storage unavailable or full */ }
  }

  get(id: string): Session | null {
    const hit = this.mem.get(id);
    if (hit) return hit;
    try {
      const raw = sessionStorage.getItem(`tunekit:${id}`);
      return raw ? (JSON.parse(raw) as Session) : null;
    } catch {
      return null;
    }
  }
}
