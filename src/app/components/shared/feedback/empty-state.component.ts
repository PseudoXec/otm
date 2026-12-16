import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type EmptyIcon = 'list' | 'search' | 'users' | 'calendar' | 'wallet' | 'car';

/**
 * "Nothing here" panel. Say what is missing and what to do about it; project a button for the next step.
 *
 *   <app-empty-state icon="list" title="No exams yet" description="Schedule one to get started.">
 *     <button class="btn-primary" (click)="open()">Schedule exam</button>
 *   </app-empty-state>
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-empty-state',
  standalone: true,
  template: `
    <div class="es" [class.compact]="compact()" role="status">
      <span class="es-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          @switch (icon()) {
            @case ('search') { <circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8.5 11h5"/> }
            @case ('users') { <path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M21 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/> }
            @case ('calendar') { <rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/> }
            @case ('wallet') { <rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20M16 15h2"/> }
            @case ('car') { <path d="M5 17h14M6 17l1-6h10l1 6M7 11l1.5-4h7L17 11"/><circle cx="8" cy="17" r="1.5"/><circle cx="16" cy="17" r="1.5"/> }
            @default { <rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/> }
          }
        </svg>
      </span>
      <h3 class="es-title">{{ title() }}</h3>
      @if (description()) { <p class="es-desc">{{ description() }}</p> }
      <div class="es-actions"><ng-content></ng-content></div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .es { display: flex; flex-direction: column; align-items: center; text-align: center; padding: var(--space-5xl) var(--space-xl); }
    .es.compact { padding: var(--space-2xl) var(--space-lg); }
    .es-icon {
      width: 56px; height: 56px; border-radius: var(--radius-circle); display: grid; place-items: center; margin-bottom: 0.85rem;
      color: var(--color-primary); background: var(--color-primary-soft);
    }
    .compact .es-icon { width: 44px; height: 44px; margin-bottom: 0.6rem; }
    .es-title { font-size: var(--font-size-lg); font-weight: 700; color: var(--text-slate-900); }
    .es-desc { margin-top: 0.3rem; max-width: 38ch; font-size: var(--font-size-subhead); line-height: 1.5; color: var(--text-muted); }
    .es-actions { margin-top: var(--space-lg); display: flex; gap: 0.6rem; flex-wrap: wrap; justify-content: center; }
    .es-actions:empty { display: none; }
  `]
})
export class EmptyStateComponent {
  readonly icon = input<EmptyIcon>('list');
  readonly title = input.required<string>();
  readonly description = input<string>('');
  readonly compact = input<boolean>(false);
}
