import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, EvaluationDto, errorMessage } from './api.service';
import { DiffItem, Row, diffRows, summarize } from './diff';
import { parseRows } from './parse';
import { SessionService } from './session.service';

@Component({
  selector: 'app-results',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="head">
      <div>
        <h1>Here's what Adaption changed</h1>
        <p class="muted">{{ fileName() }}</p>
      </div>
      <div class="actions">
        <a class="btn accent" [href]="downloadUrl()">Download improved dataset</a>
        <a class="btn ghost" routerLink="/">New dataset</a>
      </div>
    </section>

    @if (error()) { <p class="error">{{ error() }}</p> }

    <section class="card score">
      @if (evalLoading()) {
        <p class="muted">Scoring dataset quality…</p>
      } @else {
       @if (quality(); as q) {
        <div class="cols">
          <div class="num"><span class="lbl">Before</span><span class="big bad">{{ q.scoreBefore.toFixed(1) }}</span><span class="grade">Grade {{ q.gradeBefore }}</span></div>
          <div class="arrow">→</div>
          <div class="num"><span class="lbl">After</span><span class="big good">{{ q.scoreAfter.toFixed(1) }}</span><span class="grade">Grade {{ q.gradeAfter }}</span></div>
          <div class="side">
            <div><strong>{{ q.improvementPercent >= 0 ? '+' : '' }}{{ q.improvementPercent.toFixed(0) }}%</strong><span class="muted"> quality improvement</span></div>
            @if (q.percentileAfter !== null) { <div><strong>{{ q.percentileAfter }}th</strong><span class="muted"> percentile after</span></div> }
            <div class="muted small">Scores are out of 10, computed by Adaption's evaluation.</div>
          </div>
        </div>
       } @else {
        <p class="muted">A quality score isn't available for this run, but the row-by-row changes are below.</p>
       }
      }
    </section>

    <section class="card">
      <div class="thead">
        <h2>Row by row</h2>
        <label class="toggle"><input type="checkbox" [checked]="onlyChanged()" (change)="onlyChanged.set($any($event.target).checked)" /> Only changed rows ({{ changedCount() }} of {{ items().length }})</label>
      </div>
      @if (hasBefore() && items().length) {
        <p class="sumline"><strong>{{ summary().rewritten }}</strong> rewritten · <strong>{{ summary().removed }}</strong> removed · <strong>{{ summary().added }}</strong> added · <strong>{{ summary().unchanged }}</strong> unchanged</p>
      }
      @if (!hasBefore()) { <p class="muted">Original rows aren't available in this browser session, so only the improved dataset is shown.</p> }
      @if (loadingRows()) { <p class="muted">Loading rows…</p> }
      <div class="rows">
        @for (it of visible(); track it.index) {
          <article class="pair">
            <div class="side before">
              <span class="lbl">Before</span>
              @if (it.before) { <p class="p">{{ cell(it.before, promptCol()) }}</p><p class="c" [class.empty]="!cell(it.before, completionCol())">{{ cell(it.before, completionCol()) || '(empty)' }}</p> }
              @else { <p class="muted">New row added by Adaption</p> }
            </div>
            <div class="side after">
              <span class="lbl">After</span>
              @if (it.after) { <p class="p">{{ cell(it.after, promptCol()) }}</p><p class="c">{{ cell(it.after, completionCol()) }}</p> }
              @else { <p class="muted">Removed (duplicate or unusable)</p> }
            </div>
          </article>
        } @empty {
          @if (!loadingRows()) { <p class="muted">No rows to show.</p> }
        }
      </div>
    </section>
  `,
  styles: [`
    .head { display: flex; justify-content: space-between; gap: 16px; align-items: flex-end; flex-wrap: wrap; margin: 16px 0 20px; }
    .head h1 { font-size: 34px; }
    .actions { display: flex; gap: 10px; }
    .score { margin-bottom: 20px; }
    .cols { display: flex; gap: 28px; align-items: center; flex-wrap: wrap; }
    .num { display: flex; flex-direction: column; }
    .lbl { font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); font-weight: 600; }
    .big { font-family: var(--serif); font-size: 76px; line-height: 1; font-weight: 700; }
    .big.bad { color: var(--bad); } .big.good { color: var(--accent); }
    .grade { font-size: 13px; color: var(--muted); }
    .arrow { font-size: 36px; color: var(--muted); }
    .side { display: flex; flex-direction: column; gap: 8px; }
    .small { font-size: 12px; }
    .thead { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; gap: 12px; flex-wrap: wrap; }
    .toggle { text-transform: none; letter-spacing: 0; font-size: 14px; display: flex; gap: 8px; align-items: center; margin: 0; cursor: pointer; }
    .sumline { margin: 0 0 14px; color: var(--muted); }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px; }
    .pair .side { border-radius: 10px; padding: 12px 14px; border: 1px solid var(--line); }
    .pair .before { background: var(--bad-soft); border-color: #ebc3b8; }
    .pair .after { background: var(--accent-soft); border-color: #b9dcd4; }
    .p { margin: 4px 0; font-weight: 600; } .c { margin: 4px 0; color: #2c3038; white-space: pre-wrap; }
    .c.empty { color: var(--bad); font-style: italic; }
    @media (max-width: 720px) { .pair { grid-template-columns: 1fr; } .big { font-size: 56px; } }
  `],
})
export class ResultsComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private session = inject(SessionService);

  private id = '';
  fileName = signal('');
  promptCol = signal('instruction');
  completionCol = signal('response');
  evaluation = signal<EvaluationDto | null>(null);
  evalLoading = signal(true);
  items = signal<DiffItem[]>([]);
  loadingRows = signal(true);
  hasBefore = signal(true);
  onlyChanged = signal(true);
  error = signal('');

  summary = () => summarize(this.items());
  quality = () => this.evaluation()?.quality ?? null;
  changedCount = () => this.items().filter((i) => i.changed).length;
  visible = () => (this.onlyChanged() ? this.items().filter((i) => i.changed) : this.items());
  downloadUrl = () => this.api.downloadUrl(this.id);
  cell = (r: Row, key: string) => r[key] ?? '';

  ngOnInit() {
    this.id = this.route.snapshot.paramMap.get('id') ?? '';
    const s = this.session.get(this.id);
    if (s) {
      this.fileName.set(s.fileName);
      this.promptCol.set(s.promptCol);
      this.completionCol.set(s.completionCol ?? '');
    }
    void this.loadEvaluation();
    void this.loadRows(s?.rows ?? []);
  }

  private async loadEvaluation() {
    // Evaluation can lag the run slightly; poll for up to ~2 minutes.
    for (let i = 0; i < 40; i++) {
      try {
        const e = await this.api.evaluation(this.id);
        this.evaluation.set(e);
        if (e.status === 'succeeded' || e.status === 'failed' || e.status === 'skipped') break;
      } catch (err) {
        this.error.set(errorMessage(err));
        break;
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
    this.evalLoading.set(false);
  }

  private async loadRows(before: Row[]) {
    try {
      const text = await this.api.downloadText(this.id);
      const after = parseRows('adapted.jsonl', text);
      this.hasBefore.set(before.length > 0);
      this.items.set(before.length > 0 ? diffRows(before, after, this.promptCol()) : after.map((a, i) => ({ index: i, before: null, after: a, changed: true })));
      if (before.length === 0) this.onlyChanged.set(false);
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.loadingRows.set(false);
    }
  }
}
