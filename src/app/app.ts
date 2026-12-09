import { ChangeDetectionStrategy, Component, ElementRef, NgZone, afterNextRender, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastContainerComponent } from './components/shared/feedback/toast-container.component';
import { ConfirmDialogComponent } from './components/shared/feedback/confirm-dialog.component';
import { OfflineBannerComponent } from './components/shared/feedback/offline-banner.component';
import { ProgressBarComponent } from './components/shared/feedback/progress-bar.component';
import { KeyboardService } from './services/keyboard.service';
import { MotionProfileService } from './motion/motion-profile.service';
import { MotionService } from './motion/motion.service';
import { RouteTransitionService } from './motion/route-transition.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, ToastContainerComponent, ConfirmDialogComponent, ProgressBarComponent, OfflineBannerComponent],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('otm');

  private readonly zone = inject(NgZone);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly profile = inject(MotionProfileService);
  private readonly motion = inject(MotionService);
  private readonly routeTransitions = inject(RouteTransitionService);
  private readonly keyboard = inject(KeyboardService);

  /** Keyboard users can jump past the sidebar straight to the page content. */
  skipToMain(event: Event): void {
    event.preventDefault();
    document.getElementById('main-content')?.focus();
  }

  constructor() {
    // GSAP, Lenis and the route-transition fallback are created once the first
    // render is done (browser only) and run outside Angular's zone.
    afterNextRender(() => {
      this.keyboard.init();
      this.zone.runOutsideAngular(() => {
        this.profile.init();
        this.routeTransitions.intro();
        this.motion.init(this.host.nativeElement);
        this.routeTransitions.init();
        // sample real frame rates while the intro plays; a slow device drops to the lite tier
        this.profile.probe(40);
      });
    });
  }
}
