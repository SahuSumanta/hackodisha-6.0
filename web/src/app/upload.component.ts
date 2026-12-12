import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService, errorMessage } from './api.service';
import type { Row } from './diff';
import { parseRows } from './parse';
import { SessionService } from './session.service';

const PROMPT_HINTS = ['instruction', 'prompt', 'question', 'input', 'query'];
const COMPLETION_HINTS = ['response', 'completion', 'answer', 'output', 'reply'];

@Component({
  selector: 'app-upload',
  standalone: true,
  template: `
    <section class="hero">
      <h1>Your fine-tuning data is probably worse than you think.</h1>
      <p class="muted">Upload an instruction dataset. Adaption cleans and improves it, then TuneKit shows you exactly what changed and how much better it scored.</p>
    </section>

    <section class="card">
      @if (!file()) {
        <label class="drop" (dragover)="$event.preventDefault()" (drop)="onDrop($event)">
          <input type="file" accept=".csv,.json,.jsonl" (change)="onPick($event)" hidden />
          <strong>Drop a file here or click to choose</strong>
          <span class="muted">CSV, JSON or JSONL · up to 500 rows · 2 MB</span>
        </label>
        <div class="demo">
          <span class="muted">No dataset handy?</span>
          <button class="btn ghost" (click)="useDemo()" [disabled]="busy()">Try the messy demo dataset</button>
        </div>
      } @else {
        <div class="filehead">
          <div>
            <h3>{{ file()!.name }}</h3>
            <span class="muted">{{ rows().length }} rows detected</span>
          </div>
          <button class="btn ghost" (click)="reset()" [disabled]="busy()">Choose another</button>
        </div>

        <div class="grid">
          <div>
            <label for="prompt">Prompt column (required)</label>
            <select id="prompt" (change)="prompt.set($any($event.target).value)">
              <option value="" [selected]="!prompt()">Select…</option>
              @for (c of columns(); track c) { <option [value]="c" [selected]="c === prompt()">{{ c }}</option> }
            </select>
          </div>
          <div>
            <label for="completion">Response column (optional)</label>
            <select id="completion" (change)="completion.set($any($event.target).value)">
              <option value="" [selected]="!completion()">None</option>
              @for (c of columns(); track c) { <option [value]="c" [selected]="c === completion()">{{ c }}</option> }
            </select>
          </div>
        </div>

        <div class="preview">
          @for (r of rows().slice(0, 3); track $index) {
            <div class="prow"><code>{{ preview(r) }}</code></div>
          }
        </div>

        <button class="btn accent" (click)="start()" [disabled]="!prompt() || busy()">
          {{ busy() ? 'Uploading…' : 'Improve my dataset' }}
        </button>
      }
      @if (error()) { <p class="error">{{ error() }}</p> }
    </section>
  `,
  styles: [`
    .hero { margin: 24px 0 28px; max-width: 720px; }
    .hero h1 { font-size: 40px; line-height: 1.1; margin-bottom: 12px; }
    .drop { display: flex; flex-direction: column; gap: 6px; align-items: center; justify-content: center; padding: 48px 16px; border: 2px dashed var(--line); border-radius: 12px; cursor: pointer; text-transform: none; letter-spacing: 0; font-size: 16px; color: var(--ink); }
    .drop:hover { border-color: var(--accent); background: var(--accent-soft); }
    .demo { display: flex; gap: 12px; align-items: center; margin-top: 16px; }
    .filehead { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 20px; align-items: center; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
    select { width: 100%; }
    .preview { background: #f2efe8; border-radius: 10px; padding: 12px; margin-bottom: 20px; overflow: hidden; }
    .prow { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 2px 0; }
    code { font-family: var(--mono); }
    @media (max-width: 640px) { .grid { grid-template-columns: 1fr; } .hero h1 { font-size: 30px; } }
  `],
})
export class UploadComponent {
  private api = inject(ApiService);
  private router = inject(Router);
  private session = inject(SessionService);

  file = signal<File | null>(null);
  rows = signal<Row[]>([]);
  columns = signal<string[]>([]);
  prompt = signal('');
  completion = signal('');
  busy = signal(false);
  error = signal('');

  onPick(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) void this.load(f);
  }

  onDrop(e: DragEvent) {
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (f) void this.load(f);
  }

  async useDemo() {
    this.error.set('');
    try {
      const res = await fetch('demo/messy.jsonl');
      if (!res.ok) throw new Error('demo missing');
      await this.load(new File([await res.blob()], 'messy-demo.jsonl'));
    } catch {
      this.error.set('Could not load the demo dataset.');
    }
  }

  async load(f: File) {
    this.error.set('');
    const rows = parseRows(f.name, await f.text());
    if (rows.length === 0) {
      this.error.set('Could not read any rows from that file. Use CSV, JSON (array of objects) or JSONL.');
      return;
    }
    const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    this.file.set(f);
    this.rows.set(rows);
    this.columns.set(columns);
    this.prompt.set(columns.find((c) => PROMPT_HINTS.includes(c.toLowerCase())) ?? '');
    this.completion.set(columns.find((c) => COMPLETION_HINTS.includes(c.toLowerCase())) ?? '');
  }

  reset() {
    this.file.set(null);
    this.rows.set([]);
    this.error.set('');
  }

  preview(r: Row): string {
    return Object.entries(r).map(([k, v]) => `${k}: ${v}`).join('  ·  ');
  }

  async start() {
    const file = this.file();
    if (!file || !this.prompt()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const up = await this.api.upload(file);
      const mapping = this.completion() ? { prompt: this.prompt(), completion: this.completion() } : { prompt: this.prompt() };
      await this.api.run(up.datasetId, mapping);
      this.session.set({
        datasetId: up.datasetId,
        fileName: file.name,
        rows: this.rows(),
        promptCol: this.prompt(),
        completionCol: this.completion() || null,
      });
      await this.router.navigate(['/run', up.datasetId]);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
