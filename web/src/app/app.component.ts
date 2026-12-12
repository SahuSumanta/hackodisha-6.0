import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink],
  template: `
    <header class="top">
      <a routerLink="/" class="brand" aria-label="TuneKit home">
        <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><rect x="1" y="5" width="16" height="3.5" rx="1.5" fill="#b3203f" opacity=".55"/><rect x="1" y="11.5" width="24" height="3.5" rx="1.5" fill="#0f1720"/><rect x="1" y="18" width="19" height="3.5" rx="1.5" fill="#0b7a5e"/></svg>
        TuneKit
      </a>
      <span class="tag">Fix your fine-tuning data, then see exactly what changed</span>
    </header>
    <main><router-outlet /></main>
    <footer class="foot">Built for HackOdisha 6.0 on the Adaption Adaptive Data API</footer>
  `,
  styles: [`
    .top { max-width: 1040px; margin: 0 auto; padding: 24px 24px 8px; display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
    .brand { display: flex; align-items: center; gap: 10px; font-family: var(--display); font-size: 24px; font-weight: 800; color: var(--ink); text-decoration: none; letter-spacing: -0.03em; }
    .tag { color: var(--muted); font-size: 14px; }
    main { max-width: 1040px; margin: 0 auto; padding: 16px 24px 56px; }
    .foot { max-width: 1040px; margin: 0 auto; padding: 0 24px 32px; color: var(--muted); font-size: 13px; }
  `],
})
export class AppComponent {}
