import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, EvaluationDto, errorMessage } from './api.service';
import { DiffItem, Row, diffRows, showEnhanced, summarize } from './diff';
import { parseRows } from './parse';
import { Seg, wordDiff } from './worddiff';
import { SessionService } from './session.service';

type RowKind = 'rewritten' | 'removed' | 'added' | 'unchanged';
interface RowView { index: number; kind: RowKind; prompt: Seg[]; response: Seg[]; long: boolean }

@Component({
  selector: 'app-results',
  standalone: true,
  imports: [RouterLink],
  template: `
    <header class="head">
      <div>
        <p class="file">{{ fileName() }}</p>
        <h1>What Adaption changed</h1>
      </div>
      <div class="actions">
        <a class="btn accent" [href]="downloadUrl()">Download improved dataset</a>
        <a class="btn ghost" routerLink="/">New dataset</a>
      </div>
    </header>

    @if (error()) { <p class="error">{{ error() }}</p> }

    <section class="score card" aria-label="Quality score">
      @if (evalLoading()) {
        <p class="muted">Scoring dataset quality…</p>
      } @else {
       @if (quality(); as q) {
        <div class="scale">
          <div class="nums">
            <div><span class="n bad">{{ q.scoreBefore.toFixed(1) }}</span><span class="g">before, grade {{ q.gradeBefore }}</span></div>
            <div class="right"><span class="n good">{{ q.scoreAfter.toFixed(1) }}</span><span class="g">after, grade {{ q.gradeAfter }}</span></div>
          </div>
          <div class="track" role="img" [attr.aria-label]="'Quality moved from ' + q.scoreBefore.toFixed(1) + ' to ' + q.scoreAfter.toFixed(1) + ' out of 10'">
            <div class="gain" [style.left.%]="q.scoreBefore * 10" [style.width.%]="(q.scoreAfter - q.scoreBefore) * 10"></div>
            <span class="pin pbad" [style.left.%]="q.scoreBefore * 10"></span>
            <span class="pin pgood" [style.left.%]="q.scoreAfter * 10"></span>
          </div>
          <div class="ticks"><span>0</span><span>5</span><span>10</span></div>
        </div>
        <ul class="facts">
          <li><strong>{{ q.improvementPercent >= 0 ? '+' : '' }}{{ q.improvementPercent.toFixed(0) }}%</strong> quality gain</li>
          @if (q.percentileAfter !== null) { <li><strong>{{ q.percentileAfter }}th</strong> percentile after</li> }
          <li class="muted">Scored out of 10 by Adaption's own evaluation</li>
        </ul>
       } @else {
        <p class="muted">No quality score came back for this run. The row-by-row changes are below.</p>
       }
      }
    </section>

    <section class="rows">
      <div class="thead">
        <h2>Row by row</h2>
        <label class="toggle"><input type="checkbox" [checked]="onlyChanged()" (change)="onlyChanged.set($any($event.target).checked)" /> Only changed rows ({{ changedCount() }} of {{ views().length }})</label>
      </div>
      @if (hasBefore() && views().length) {
        <p class="sumline">
          <span><b>{{ summary().rewritten }}</b> rewritten</span>
          <span><b>{{ summary().removed }}</b> removed</span>
          <span><b>{{ summary().added }}</b> added</span>
          <span><b>{{ summary().unchanged }}</b> unchanged</span>
          <span class="legend"><span class="del">removed text</span> <span class="add">added text</span></span>
        </p>
      }
      @if (!hasBefore()) { <p class="muted">Your original rows aren't in this browser session, so only the improved dataset is shown.</p> }
      @if (loadingRows()) { <p class="muted">Loading rows…</p> }

      @for (v of visible(); track v.index) {
        <article class="row" [class]="'row ' + v.kind">
          <div class="rh"><span class="chip">{{ chip(v.kind) }}</span><span class="idx">Row {{ v.index + 1 }}</span></div>
          <div class="body" [class.clamp]="v.long && !isOpen(v.index)">
            <p class="p">@for (s of v.prompt; track $index) { <span [class]="s.kind">{{ s.text }}</span> }</p>
            @if (v.response.length) {
              <p class="c">@for (s of v.response; track $index) { <span [class]="s.kind">{{ s.text }}</span> }</p>
            } @else if (v.kind !== 'removed') {
              <p class="c empty">No answer</p>
            }
          </div>
          @if (v.long) { <button class="more" (click)="toggle(v.index)">{{ isOpen(v.index) ? 'Show less' : 'Show the full answer' }}</button> }
        </article>
      } @empty {
        @if (!loadingRows()) { <p class="muted">No rows to show.</p> }
      }
    </section>
  `,
  styles: [`
    .head { display: flex; justify-content: space-between; gap: 16px; align-items: flex-end; flex-wrap: wrap; margin: 20px 0 22px; }
    .file { margin: 0 0 8px; color: var(--muted); font-size: 14px; }
    h1 { font-size: clamp(30px, 5vw, 46px); }
    .actions { display: flex; gap: 10px; flex-wrap: wrap; }
    .score { margin-bottom: 32px; display: grid; grid-template-columns: 1.6fr 1fr; gap: 32px; align-items: center; }
    .nums { display: flex; justify-content: space-between; margin-bottom: 14px; }
    .nums .right { text-align: right; }
    .n { display: block; font-family: var(--display); font-weight: 800; font-size: 64px; line-height: 1; letter-spacing: -0.04em; }
    .n.bad { color: var(--del); } .n.good { color: var(--add); }
    .g { font-size: 14px; color: var(--muted); }
    .track { position: relative; height: 10px; background: var(--line); border-radius: 2px; }
    .gain { position: absolute; top: 0; bottom: 0; background: linear-gradient(90deg, var(--del), var(--add)); border-radius: 2px; }
    .pin { position: absolute; top: -5px; width: 4px; height: 20px; margin-left: -2px; border-radius: 1px; }
    .pbad { background: var(--del); } .pgood { background: var(--add); }
    .ticks { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); margin-top: 6px; font-family: var(--mono); }
    .facts { list-style: none; margin: 0; padding: 0 0 0 28px; border-left: 1.5px solid var(--line); display: grid; gap: 8px; }
    .facts strong { font-size: 22px; font-family: var(--display); }
    .thead { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 8px; }
    .thead h2 { font-size: 26px; }
    .toggle { font-weight: 500; font-size: 14px; display: flex; gap: 8px; align-items: center; margin: 0; cursor: pointer; }
    .sumline { display: flex; flex-wrap: wrap; gap: 6px 20px; margin: 0 0 16px; color: var(--muted); font-size: 14px; }
    .sumline b { color: var(--ink); }
    .legend { margin-left: auto; display: flex; gap: 8px; font-family: var(--mono); font-size: 12px; }
    .legend span { padding: 1px 6px; border-radius: 3px; }
    .row { background: var(--surface); border: 1px solid var(--line); border-left: 4px solid var(--line-strong); border-radius: 4px 10px 10px 4px; padding: 14px 18px 16px; margin-bottom: 12px; }
    .row.rewritten { border-left-color: var(--blue); } .row.removed { border-left-color: var(--del); } .row.added { border-left-color: var(--add); }
    .rh { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
    .chip { font-size: 13px; font-weight: 600; padding: 1px 8px; border-radius: 3px; background: var(--bg); }
    .rewritten .chip { background: var(--blue-soft); color: var(--blue); } .removed .chip { background: var(--del-soft); color: var(--del); } .added .chip { background: var(--add-soft); color: var(--add); }
    .idx { font-size: 13px; color: var(--muted); font-family: var(--mono); }
    .body { font-family: var(--mono); font-size: 13.5px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
    .body.clamp { max-height: 9.5em; overflow: hidden; -webkit-mask-image: linear-gradient(#000 70%, transparent); mask-image: linear-gradient(#000 70%, transparent); }
    .p { margin: 0 0 6px; font-weight: 500; } .c { margin: 0; color: #2a3340; } .c.empty { color: var(--del); }
    .more { margin-top: 8px; font: inherit; font-size: 13px; font-weight: 600; color: var(--blue); background: none; border: 0; padding: 0; cursor: pointer; text-decoration: underline; }
    @media (max-width: 760px) { .score { grid-template-columns: 1fr; gap: 20px; } .facts { padding: 16px 0 0; border-left: 0; border-top: 1.5px solid var(--line); } .n { font-size: 48px; } .legend { margin-left: 0; } }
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
  open = signal<Set<number>>(new Set());
  loadingRows = signal(true);
  hasBefore = signal(true);
  onlyChanged = signal(true);
  error = signal('');

  summary = () => summarize(this.items());
  quality = () => this.evaluation()?.quality ?? null;
  changedCount = () => this.items().filter((i) => i.changed).length;
  views = () => this.items().map((it) => this.toView(it));
  visible = () => (this.onlyChanged() ? this.views().filter((v) => v.kind !== 'unchanged') : this.views());
  downloadUrl = () => this.api.downloadUrl(this.id);
  isOpen = (i: number) => this.open().has(i);
  toggle = (i: number) => this.open.update((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; });
  chip = (k: RowKind) => ({ rewritten: 'Rewritten', removed: 'Removed', added: 'New row', unchanged: 'Unchanged' })[k];
  private cache = new WeakMap<DiffItem, RowView>();

  private toView(it: DiffItem): RowView {
    const hit = this.cache.get(it);
    if (hit) return hit;
    const p = this.promptCol(), c = this.completionCol();
    const bp = it.before?.[p] ?? '', bc = it.before?.[c] ?? '';
    const ap = it.after?.[p] ?? '', ac = it.after?.[c] ?? '';
    const kind: RowKind = it.before && !it.after ? 'removed' : !it.before && it.after ? 'added' : it.changed ? 'rewritten' : 'unchanged';
    const seg = (x: string, y: string): Seg[] => (kind === 'removed' ? (x ? [{ kind: 'del', text: x }] : []) : kind === 'added' ? (y ? [{ kind: 'add', text: y }] : []) : wordDiff(x, y));
    const v: RowView = { index: it.index, kind, prompt: seg(bp, ap), response: seg(bc, ac), long: Math.max(bc.length, ac.length) > 360 };
    this.cache.set(it, v);
    return v;
  }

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
      const raw = before.length > 0 ? diffRows(before, after, this.promptCol()) : after.map((a, i) => ({ index: i, before: null, after: a, changed: true }));
      this.items.set(showEnhanced(raw, this.promptCol(), this.completionCol()));
      if (before.length === 0) this.onlyChanged.set(false);
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.loadingRows.set(false);
    }
  }
}
