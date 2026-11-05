import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

/** One step of a trail. Use `route` to go to another page, or `action` for in-page steps. The last crumb is the current page. */
export interface Crumb {
  label: string;
  route?: string;
  action?: () => void;
}

@Component({
  selector: 'app-breadcrumbs',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <nav class="crumbs" aria-label="Breadcrumb" *ngIf="items.length > 0">
      <ol>
        <li *ngFor="let c of items; let last = last">
          <ng-container *ngIf="!last; else current">
            <a *ngIf="c.route; else step" [routerLink]="c.route">{{ c.label }}</a>
            <ng-template #step>
              <button type="button" (click)="c.action?.()">{{ c.label }}</button>
            </ng-template>
            <span class="sep" aria-hidden="true">/</span>
          </ng-container>
          <ng-template #current>
            <span class="current" aria-current="page">{{ c.label }}</span>
          </ng-template>
        </li>
      </ol>
    </nav>
  `,
  styles: [`
    :host { display: block; }
    ol { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; font-size: 0.8125rem; }
    li { display: inline-flex; align-items: center; gap: 0.5rem; min-width: 0; }
    a, button { color: var(--color-primary-dark); background: none; border: none; padding: 0.1rem 0.15rem; font: inherit; font-weight: 600; text-decoration: none; cursor: pointer; border-radius: 4px; }
    a:hover, button:hover { text-decoration: underline; text-underline-offset: 3px; }
    a:focus-visible, button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
    .sep { color: var(--text-muted); user-select: none; }
    .current { color: var(--text-muted); font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 28ch; }
  `]
})
export class BreadcrumbsComponent {
  @Input() items: Crumb[] = [];
}
