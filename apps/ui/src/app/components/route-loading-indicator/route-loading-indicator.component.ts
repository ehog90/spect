import { Component, inject } from '@angular/core';
import { Router, NavigationStart, NavigationEnd, NavigationError, NavigationCancel } from '@angular/router';
import { signal } from '@angular/core';

@Component({
   selector: 'regor-route-loading-indicator',
   template: `
      @if (isLoading()) {
         <div class="route-loading-bar" role="progressbar" aria-label="Oldal betöltése"></div>
      }
   `,
   styles: [`
      // A thin bar under the top edge: the current page stays usable while the next one's code downloads.
      .route-loading-bar {
         position: fixed;
         top: 0;
         left: 0;
         right: 0;
         height: 3px;
         z-index: 9999;
         pointer-events: none;
         background: linear-gradient(90deg, transparent, var(--bs-danger), transparent) 0 0 / 40% 100% no-repeat;
         animation: route-loading 1s ease-in-out infinite;
      }

      @keyframes route-loading {
         from {
            background-position-x: -60%;
         }

         to {
            background-position-x: 160%;
         }
      }
   `],
   standalone: true,
})
export class RouteLoadingIndicatorComponent {
   private readonly router = inject(Router);
   public readonly isLoading = signal(false);
   private loadingTimeout: number | null = null;

   constructor() {
      this.router.events.subscribe(event => {
         if (event instanceof NavigationStart) {
            this.startLoading();
         } else if (
            event instanceof NavigationEnd ||
            event instanceof NavigationError ||
            event instanceof NavigationCancel
         ) {
            this.stopLoading();
         }
      });
   }

   private startLoading(): void {
      this.loadingTimeout = window.setTimeout(() => {
         this.isLoading.set(true);
      }, 100);
   }

   private stopLoading(): void {
      if (this.loadingTimeout !== null) {
         clearTimeout(this.loadingTimeout);
         this.loadingTimeout = null;
      }
      this.isLoading.set(false);
   }
}
