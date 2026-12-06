import { Component, HostListener, OnInit, inject } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { Store } from '@ngxs/store';
import { AppScrollService } from '@services/app-scroll.service';
import { ShellReturnService } from '@services/shell-return.service';
import { VisualViewportService } from '@services/visual-viewport.service';

import { LiveDataService } from './services/live-data.service';
import { ToastContainerComponent } from './components/toast/toast-container.component';
import { RouteLoadingIndicatorComponent } from './components/route-loading-indicator/route-loading-indicator.component';
import { RefreshNotificationStatus } from './store/notification/notification.actions';

/**
 * The root: only what every layout shares (live data, notifications, toasts, the route loading bar). The pages are
 * routed either into the classic shell (`AppShellComponent`) or into a full-screen layout of their own (`/chat`).
 */
@Component({
   selector: 'regor-root',
   template: `
      <regor-route-loading-indicator />
      <router-outlet />
      <regor-toast-container />
   `,
   imports: [RouterOutlet, ToastContainerComponent, RouteLoadingIndicatorComponent],
})
export class AppComponent implements OnInit {
   private readonly liveDataService = inject(LiveDataService);
   private readonly router = inject(Router);
   private readonly store = inject(Store);
   private readonly appScroll = inject(AppScrollService);
   private readonly shellReturn = inject(ShellReturnService);

   constructor() {
      // Started with the app: it lays the layouts out above the on-screen keyboard.
      inject(VisualViewportService);

      // The page scrolls inside `#content`, and the keyboard (arrows, Page Up/Down, Space) only scrolls a container
      // that holds focus. So after each navigation, focus lands in the content unless the user is somewhere useful.
      this.router.events
         .pipe(
            filter((event) => event instanceof NavigationEnd),
            takeUntilDestroyed(),
         )
         .subscribe((event) => {
            this.shellReturn.visited(event.urlAfterRedirects);
            this.focusContentIfIdle();
         });
   }

   public ngOnInit() {
      this.liveDataService.startTicks();
      this.store.dispatch(new RefreshNotificationStatus());
   }

   @HostListener('document:visibilitychange')
   public visibilitychange() {
      if (document.hidden) {
         this.liveDataService.stopTicks();
      } else {
         this.liveDataService.startTicks();
      }
   }

   private focusContentIfIdle() {
      const active = document.activeElement;
      const idle = !active || active === document.body || !!active.closest('#sidebar, regor-header, .ws-side, .ws-head');
      if (idle) {
         this.appScroll.element.focus({ preventScroll: true });
      }
   }
}
