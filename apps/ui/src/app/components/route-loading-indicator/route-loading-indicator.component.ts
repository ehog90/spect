import { Component, inject } from '@angular/core';
import { Router, NavigationStart, NavigationEnd, NavigationError, NavigationCancel } from '@angular/router';
import { signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

@Component({
   selector: 'regor-route-loading-indicator',
   template: `
      @if (isLoading()) {
         <div class="route-loading-indicator">
            <fa-icon [icon]="['fas', 'spinner']" animation="spin" />
            <span>Betöltés...</span>
         </div>
      }
   `,
   styles: [`
      .route-loading-indicator {
         position: fixed;
         top: 0;
         left: 0;
         right: 0;
         bottom: 0;
         display: flex;
         flex-direction: column;
         align-items: center;
         justify-content: center;
         gap: 1rem;
         background: var(--color-bg-primary);
         z-index: 9999;
         font-size: 1.5rem;
         color: var(--color-text-primary);
      }

      fa-icon {
         font-size: 2rem;
      }
   `],
   standalone: true,
   imports: [FaIconComponent],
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
