import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService, errorMessage } from './api.service';
import type { Row } from './diff';
import { parseRows } from './parse';
import { EXAMPLE_ID, EXAMPLE_SESSION } from './example';
import { SessionService } from './session.service';

const PROMPT_HINTS = ['instruction', 'prompt', 'question', 'input', 'query'];
const COMPLETION_HINTS = ['response', 'completion', 'answer', 'output', 'reply'];

@Component({
  selector: 'app-upload',
  standalone: true,
  template: `
    <section class="hero">
      <div class="copy">
        <h1>Your fine-tuning data is probably worse than you think.</h1>
        <p>Upload an instruction dataset. Adaption cleans it, and TuneKit shows every change as a redline, with the quality score before and after.</p>
      </div>
      <figure class="sample" aria-label="Example of a change">
        <figcaption>One row, before and after</figcaption>
        <p class="q">Explain HTTP status 404</p>
        <p class="a"><span class="del">not found</span> <span class="add">HTTP Status 404, commonly known as "404 Not Found," is a standard response code indicating that the server cannot find the requested resource.</span></p>
        <p class="src">Real output from the Adaption API</p>
      </figure>
    </section>

    <section class="card">
      @if (!file()) {
        <label class="drop" (dragover)="$event.preventDefault()" (drop)="onDrop($event)">
          <input type="file" accept=".csv,.json,.jsonl" (change)="onPick($event)" hidden />
          <strong>Drop a dataset here, or click to choose one</strong>
          <span class="muted">CSV, JSON or JSONL. Up to 500 rows and 2 MB.</span>
        </label>
        <div class="alts">
          <button class="btn ghost" (click)="useDemo()" [disabled]="busy()">Run the messy demo dataset</button>
          <button class="btn ghost" (click)="openExample()">See a finished result</button>
          <span class="muted small">A real run takes several minutes. The finished result opens instantly.</span>
        </div>
      } @else {
        <div class="filehead">
          <div>
            <h2>{{ file()!.name }}</h2>
            <span class="muted">{{ rows().length }} rows found</span>
          </div>
          <button class="btn ghost" (click)="reset()" [disabled]="busy()">Choose another file</button>
        </div>

        <div class="grid">
          <div>
            <label for="prompt">Which column holds the prompts?</label>
            <select id="prompt" (change)="prompt.set($any($event.target).value)">
              <option value="" [selected]="!prompt()">Select a column</option>
              @for (c of columns(); track c) { <option [value]="c" [selected]="c === prompt()">{{ c }}</option> }
            </select>
          </div>
          <div>
            <label for="completion">Which column holds the answers? (optional)</label>
            <select id="completion" (change)="completion.set($any($event.target).value)">
              <option value="" [selected]="!completion()">No answer column</option>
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
    .hero { display: grid; grid-template-columns: 1.25fr 1fr; gap: 40px; align-items: center; margin: 28px 0 32px; }
    h1 { font-size: clamp(34px, 5.4vw, 58px); margin-bottom: 16px; }
    .copy p { margin: 0; font-size: 18px; color: var(--muted); max-width: 52ch; }
    .sample { margin: 0; background: var(--surface); border: 1.5px solid var(--ink); border-radius: 10px 10px 10px 2px; padding: 18px 20px; font-family: var(--mono); font-size: 13px; line-height: 1.7; }
    .sample figcaption { font-family: var(--sans); font-weight: 600; font-size: 14px; margin-bottom: 10px; }
    .sample p { margin: 0 0 6px; } .sample .q { font-weight: 500; }
    .sample .src { font-family: var(--sans); color: var(--muted); font-size: 12px; margin: 10px 0 0; }
    .drop { display: flex; flex-direction: column; gap: 6px; align-items: center; justify-content: center; padding: 44px 16px; border: 2px dashed var(--line-strong); border-radius: 8px; cursor: pointer; font-size: 17px; font-weight: 400; color: var(--ink); margin: 0; }
    .drop:hover, .drop:focus-within { border-color: var(--blue); background: var(--blue-soft); }
    .alts { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-top: 18px; }
    .small { font-size: 13px; }
    .filehead { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 20px; align-items: center; }
    .filehead h2 { font-size: 22px; margin-bottom: 2px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
    select { width: 100%; }
    .preview { background: var(--bg); border-radius: 6px; padding: 12px 14px; margin-bottom: 20px; overflow: hidden; }
    .prow { font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 2px 0; }
    code { font-family: var(--mono); }
    @media (max-width: 820px) { .hero { grid-template-columns: 1fr; gap: 24px; } .grid { grid-template-columns: 1fr; } }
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

  async openExample() {
    this.session.set(EXAMPLE_SESSION);
    await this.router.navigate(['/results', EXAMPLE_ID]);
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
      const run = await this.api.run(up.datasetId, mapping);
      this.session.set({
        datasetId: up.datasetId,
        fileName: file.name,
        rows: this.rows(),
        promptCol: this.prompt(),
        completionCol: this.completion() || null,
        estimatedMinutes: run.estimatedMinutes,
        startedAt: Date.now(),
      });
      await this.router.navigate(['/run', up.datasetId]);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
