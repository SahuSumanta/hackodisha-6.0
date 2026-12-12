import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService, StatusDto, errorMessage } from './api.service';
import { displayPercent, progressLabel } from './progress';
import { SessionService } from './session.service';

@Component({
  selector: 'app-run',
  standalone: true,
  imports: [RouterLink],
  template: `
    @if (failed()) {
      <section class="card fail">
        <h1>The run didn't finish</h1>
        <p class="error">{{ failure() }}</p>
        <div class="row">
          <button class="btn accent" (click)="retry()" [disabled]="!canRetry()">Try again</button>
          <a class="btn ghost" routerLink="/">Start over</a>
        </div>
      </section>
    } @else {
      <header class="head">
        <p class="file">{{ fileName() }}@if (rowTotal()) { <span> · {{ rowTotal() }} rows</span> }</p>
        <h1>Adaption is working on your data</h1>
        <p class="lede">It removes duplicates, fixes weak prompts and rewrites thin answers. Keep this tab open: the results appear here the moment the run finishes.</p>
      </header>

      <div class="layout">
        <ol class="steps" aria-label="Run progress">
          <li class="done"><span class="dot"></span><div><strong>Uploaded</strong><span class="muted">{{ fileName() }}</span></div></li>
          <li [class.done]="imported()"><span class="dot"></span><div><strong>Imported by Adaption</strong><span class="muted">@if (rowTotal()) { {{ rowTotal() }} rows read }</span></div></li>
          <li class="done"><span class="dot"></span><div><strong>Run started</strong><span class="muted">Adaption queued the job</span></div></li>
          <li class="active"><span class="dot live"></span><div><strong>Improving rows</strong><span class="muted">{{ stateText() }}</span></div></li>
          <li><span class="dot"></span><div><strong>Scored and ready</strong><span class="muted">Before and after quality, row by row</span></div></li>
        </ol>

        <aside class="panel" aria-live="polite">
          <div class="pulse"><span class="beat"></span>Live from Adaption</div>
          <dl>
            <div><dt>Status</dt><dd>{{ status()?.state ?? 'connecting' }}</dd></div>
            <div><dt>Last checked</dt><dd>{{ sinceCheck() }}s ago</dd></div>
            <div><dt>Elapsed</dt><dd class="mono">{{ clock() }}</dd></div>
            @if (est()) { <div><dt>Adaption's estimate</dt><dd class="mono">about {{ est() }} min</dd></div> }
          </dl>
          <div class="bar" role="progressbar" [attr.aria-valuenow]="pct()" aria-valuemin="0" aria-valuemax="100"><div class="fill" [style.width.%]="pct()"></div></div>
          <p class="small muted">{{ label() }}. {{ real() ? '' : 'The bar follows the time estimate because Adaption does not report row-level progress during a run.' }}</p>
          @if (late()) { <p class="note">This run is past its estimate. Runs share a queue on Adaption's side, and yours is still active.</p> }
          @if (error()) { <p class="error">{{ error() }}</p> }
        </aside>
      </div>

      @if (sample().length) {
        <section class="sample">
          <h2>In this run</h2>
          @for (r of sample(); track $index) { <p class="mono">{{ r }}</p> }
        </section>
      }
    }
  `,
  styles: [`
    .head { margin: 20px 0 28px; max-width: 720px; }
    .file { margin: 0 0 8px; color: var(--muted); font-size: 14px; }
    h1 { font-size: clamp(30px, 5vw, 46px); margin-bottom: 12px; }
    .lede { margin: 0; color: var(--muted); font-size: 17px; max-width: 60ch; }
    .layout { display: grid; grid-template-columns: 1.1fr 1fr; gap: 20px; align-items: start; }
    .steps { list-style: none; margin: 0; padding: 0; position: relative; }
    .steps li { display: flex; gap: 16px; padding: 0 0 22px; position: relative; color: var(--muted); }
    .steps li:not(:last-child)::before { content: ''; position: absolute; left: 8px; top: 22px; bottom: 2px; width: 2px; background: var(--line); }
    .steps li.done:not(:last-child)::before { background: var(--add); }
    .steps li > div { display: flex; flex-direction: column; line-height: 1.35; }
    .steps strong { color: var(--ink); font-weight: 600; }
    .steps li:not(.done):not(.active) strong { color: var(--muted); }
    .dot { flex: none; width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--line-strong); background: var(--bg); margin-top: 2px; }
    .done .dot { background: var(--add); border-color: var(--add); box-shadow: inset 0 0 0 4px var(--add); background-image: none; }
    .done .dot::after { content: ''; display: block; width: 5px; height: 9px; border: solid #fff; border-width: 0 2px 2px 0; transform: translate(4px, 0) rotate(45deg); }
    .dot.live { border-color: var(--blue); background: var(--blue-soft); animation: ring 1.8s ease-out infinite; }
    @keyframes ring { 0% { box-shadow: 0 0 0 0 rgba(35,71,232,.35); } 100% { box-shadow: 0 0 0 12px rgba(35,71,232,0); } }
    .panel { background: var(--surface); border: 1.5px solid var(--ink); border-radius: 10px; padding: 20px; }
    .pulse { display: flex; align-items: center; gap: 10px; font-weight: 600; margin-bottom: 14px; }
    .beat { width: 10px; height: 10px; border-radius: 50%; background: var(--add); animation: ring2 1.6s ease-out infinite; }
    @keyframes ring2 { 0% { box-shadow: 0 0 0 0 rgba(11,122,94,.45); } 100% { box-shadow: 0 0 0 10px rgba(11,122,94,0); } }
    dl { margin: 0 0 16px; }
    dl > div { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid var(--line); font-size: 15px; }
    dt { color: var(--muted); } dd { margin: 0; font-weight: 600; }
    .mono { font-family: var(--mono); font-weight: 500; }
    .bar { height: 8px; background: var(--line); border-radius: 2px; overflow: hidden; }
    .fill { height: 100%; background: var(--blue); transition: width .8s ease; }
    .small { font-size: 13px; margin: 10px 0 0; }
    .note { margin: 12px 0 0; padding: 10px 12px; background: var(--blue-soft); border-radius: 6px; font-size: 14px; }
    .sample { margin-top: 28px; }
    .sample h2 { font-size: 18px; margin-bottom: 10px; }
    .sample p { margin: 0; padding: 7px 0; border-top: 1px solid var(--line); font-size: 13px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .fail { max-width: 620px; margin-top: 24px; } .fail h1 { font-size: 32px; margin-bottom: 14px; }
    .row { display: flex; gap: 12px; margin-top: 16px; }
    @media (max-width: 820px) { .layout { grid-template-columns: 1fr; } }
  `],
})
export class RunComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private session = inject(SessionService);

  private id = '';
  private timer?: ReturnType<typeof setInterval>;
  private tick?: ReturnType<typeof setInterval>;
  private misses = 0;

  status = signal<StatusDto | null>(null);
  failed = signal(false);
  failure = signal('');
  error = signal('');
  elapsed = signal(0);
  sinceCheck = signal(0);
  private lastCheck = Date.now();
  private base = Date.now();

  est = () => this.session.get(this.id)?.estimatedMinutes ?? null;
  fileName = () => this.session.get(this.id)?.fileName ?? 'your dataset';
  rowTotal = () => this.status()?.totalRows ?? this.status()?.rowCount ?? this.session.get(this.id)?.rows.length ?? 0;
  imported = () => (this.status()?.rowCount ?? 0) > 0;
  real = () => (this.status()?.percent ?? 0) > 0;
  late = () => { const e = this.est(); return !!e && this.elapsed() > e * 60 && !this.real(); };
  stateText = () => (this.status()?.state === 'running' ? 'Adaption is rewriting rows' : 'Waiting for Adaption to start');
  sample = () => { const s = this.session.get(this.id); return s ? s.rows.slice(0, 4).map((r) => r[s.promptCol] ?? '') : []; };
  pct = () => displayPercent(this.status()?.percent, this.elapsed(), this.est());
  clock = () => `${Math.floor(this.elapsed() / 60)}:${String(this.elapsed() % 60).padStart(2, '0')}`;
  canRetry = () => !!this.session.get(this.id);
  label = () => progressLabel(this.status(), this.elapsed(), this.est());

  ngOnInit() {
    this.id = this.route.snapshot.paramMap.get('id') ?? '';
    this.begin();
  }

  ngOnDestroy() {
    this.stop();
  }

  private begin() {
    this.failed.set(false);
    this.error.set('');
    this.base = this.session.get(this.id)?.startedAt ?? Date.now();
    this.lastCheck = Date.now();
    this.elapsed.set(Math.floor((Date.now() - this.base) / 1000));
    this.misses = 0;
    this.stop();
    this.tick = setInterval(() => {
      this.elapsed.set(Math.floor((Date.now() - this.base) / 1000));
      this.sinceCheck.set(Math.floor((Date.now() - this.lastCheck) / 1000));
    }, 1000);
    void this.poll();
    this.timer = setInterval(() => void this.poll(), 3000);
  }

  private stop() {
    if (this.timer) clearInterval(this.timer);
    if (this.tick) clearInterval(this.tick);
  }

  private async poll() {
    try {
      const s = await this.api.status(this.id);
      this.misses = 0;
      this.error.set('');
      this.status.set(s);
      this.lastCheck = Date.now();
      this.sinceCheck.set(0);
      if (s.state === 'succeeded') {
        this.stop();
        await this.router.navigate(['/results', this.id]);
      } else if (s.state === 'failed') {
        this.stop();
        this.failure.set(s.message || 'Adaption reported that the run failed.');
        this.failed.set(true);
      }
    } catch (e) {
      this.misses++;
      this.error.set(errorMessage(e));
      if (this.misses >= 5) {
        this.stop();
        this.failure.set(errorMessage(e));
        this.failed.set(true);
      }
    }
  }

  async retry() {
    const s = this.session.get(this.id);
    if (!s) return;
    try {
      await this.api.run(this.id, s.completionCol ? { prompt: s.promptCol, completion: s.completionCol } : { prompt: s.promptCol });
      this.session.set({ ...s, startedAt: Date.now() });
      this.begin();
    } catch (e) {
      this.failure.set(errorMessage(e));
    }
  }
}
