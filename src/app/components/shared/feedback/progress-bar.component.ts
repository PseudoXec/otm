import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LoadingService } from '../../../services/loading.service';

/** Slim page-level progress bar (route changes, data calls, HTTP requests). */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-progress-bar',
  standalone: true,
  template: `
    <div
      class="pb"
      [class.on]="loading.visible()"
      role="progressbar"
      aria-label="Loading"
      [attr.aria-hidden]="loading.visible() ? null : 'true'"
      aria-valuemin="0"
      aria-valuemax="100"
      [attr.aria-valuenow]="loading.progress() | number: '1.0-0'"
    >
      <div class="pb-fill" [style.transform]="'scaleX(' + loading.progress() / 100 + ')'"></div>
    </div>
  `,
  styles: [`
    .pb { position: fixed; top: 0; left: 0; right: 0; height: 3px; z-index: 100002; opacity: 0; transition: opacity 0.25s ease; pointer-events: none; }
    .pb.on { opacity: 1; }
    .pb-fill {
      height: 100%;
      transform-origin: left center;
      transition: transform 0.2s ease-out;
      background: linear-gradient(90deg, var(--color-primary-light), var(--color-primary));
      box-shadow: 0 0 8px var(--color-primary-light);
    }
    @media (prefers-reduced-motion: reduce) { .pb, .pb-fill { transition: none; } }
  `],
  imports: [DecimalPipe]
})
export class ProgressBarComponent {
  readonly loading = inject(LoadingService);
}
