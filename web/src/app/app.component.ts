import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink],
  template: `
    <header class="top">
      <a routerLink="/" class="brand">TuneKit<span>.</span></a>
      <span class="tag">Make your training data worth training on</span>
    </header>
    <main><router-outlet /></main>
    <footer class="foot">Built for HackOdisha 6.0 on the Adaption Adaptive Data API</footer>
  `,
  styles: [`
    .top { max-width: 980px; margin: 0 auto; padding: 28px 24px 8px; display: flex; align-items: baseline; gap: 16px; flex-wrap: wrap; }
    .brand { font-family: var(--serif); font-size: 28px; font-weight: 700; color: var(--ink); text-decoration: none; letter-spacing: -0.02em; }
    .brand span { color: var(--accent); }
    .tag { color: var(--muted); font-size: 14px; }
    main { max-width: 980px; margin: 0 auto; padding: 16px 24px 48px; }
    .foot { max-width: 980px; margin: 0 auto; padding: 0 24px 32px; color: var(--muted); font-size: 12px; }
  `],
})
export class AppComponent {}
