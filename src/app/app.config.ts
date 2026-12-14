import { ApplicationConfig, inject, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withPreloading, withViewTransitions } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { apiErrorInterceptor } from './interceptors/api-error.interceptor';
import { authInterceptor } from './interceptors/auth.interceptor';
import { loadingInterceptor } from './interceptors/loading.interceptor';
import { IdlePreloadStrategy } from './motion/idle-preload.strategy';
import { RouteTransitionService } from './motion/route-transition.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withPreloading(IdlePreloadStrategy),
      // Native View Transitions; RouteTransitionService supplies the GSAP fallback
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: (info) => inject(RouteTransitionService).onViewTransitionCreated(info)
      })
    ),
    provideHttpClient(withInterceptors([authInterceptor, loadingInterceptor, apiErrorInterceptor]))
  ]
};
