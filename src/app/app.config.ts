import { ApplicationConfig, inject, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withPreloading, withViewTransitions } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { apiErrorInterceptor } from './interceptors/api-error.interceptor';
import { authInterceptor } from './interceptors/auth.interceptor';
import { loadingInterceptor } from './interceptors/loading.interceptor';
import { mockApiInterceptor } from './interceptors/mock-api.interceptor';
import { IdlePreloadStrategy } from './motion/idle-preload.strategy';
import { environment } from '../environments/environment';
import { registerSchedulingMocks } from './mock/scheduling.mock';
import { registerScholarshipMocks } from './mock/scholarship.mock';
import { registerTravelOrderMocks } from './mock/travel-order.mock';
import { registerAuthMocks } from './mock/auth.mock';
import { RouteTransitionService } from './motion/route-transition.service';

if (environment.useMocks) {
  registerSchedulingMocks({ seed: false });
  registerScholarshipMocks({ seed: false });
  registerTravelOrderMocks();
  registerAuthMocks();
}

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
    provideHttpClient(withInterceptors([authInterceptor, loadingInterceptor, apiErrorInterceptor, mockApiInterceptor]))
  ]
};
