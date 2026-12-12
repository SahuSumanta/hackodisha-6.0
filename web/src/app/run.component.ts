import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService, StatusDto, errorMessage } from './api.service';
import { SessionService } from './session.service';

@Component({
  selector: 'app-run',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="card">
      @if (failed()) {
        <h2>The run didn't finish</h2>
        <p class="error">{{ failure() }}</p>
        <div class="row">
          <button class="btn accent" (click)="retry()" [disabled]="!canRetry()">Retry</button>
          <a class="btn ghost" routerLink="/">Start over</a>
        </div>
      } @else {
        <h2>Adaption is improving your dataset</h2>
        <p class="muted">Deduplicating, rephrasing weak prompts and rewriting low-quality answers. This can take a few minutes.</p>
        <div class="bar"><div class="fill" [style.width.%]="pct()"></div></div>
        <div class="meta">
          <span>{{ label() }}</span>
          <span class="muted">{{ elapsed() }}s elapsed</span>
        </div>
        @if (slow()) { <p class="muted">Still working. Larger files take longer; you can leave this page open.</p> }
        @if (error()) { <p class="error">{{ error() }}</p> }
      }
    </section>
  `,
  styles: [`
    h2 { margin-bottom: 8px; font-size: 28px; }
    .bar { height: 12px; background: #ece7dd; border-radius: 99px; overflow: hidden; margin: 24px 0 10px; }
    .fill { height: 100%; background: var(--accent); border-radius: 99px; transition: width .6s ease; min-width: 4%; }
    .meta { display: flex; justify-content: space-between; font-size: 14px; }
    .row { display: flex; gap: 12px; margin-top: 16px; }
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

  pct = () => this.status()?.percent ?? 4;
  slow = () => this.elapsed() > 120;
  canRetry = () => !!this.session.get(this.id);
  label = () => {
    const s = this.status();
    if (!s || s.percent === null) return 'Queued…';
    return `${s.processedRows ?? 0} of ${s.totalRows ?? '?'} rows · ${Math.round(s.percent)}%`;
  };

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
    this.elapsed.set(0);
    this.misses = 0;
    this.stop();
    this.tick = setInterval(() => this.elapsed.update((n) => n + 1), 1000);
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
      this.begin();
    } catch (e) {
      this.failure.set(errorMessage(e));
    }
  }
}
