import { Component, DestroyRef, afterNextRender, inject, model, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppScrollService } from '@services/app-scroll.service';
import { BackfillStatusComponent } from '../backfill-status/backfill-status.component';
import { HeaderAiComponent } from '../header-ai/header-ai.component';
import { LiveIconFlowComponent } from '../live-icon-flow/live-icon-flow.component';
import { LiveStatInfoboxComponent } from '../live-stat-infobox/live-stat-infobox.component';
import { OutdatedUsersBackfillStatusComponent } from '../outdated-users-backfill-status/outdated-users-backfill-status.component';
import { SpectLogoComponent } from '../spect-logo/spect-logo.component';

/** Scroll offset (px) after which the header lifts off the page with a stronger shadow. */
const SCROLLED_THRESHOLD_PX = 4;

@Component({
   selector: 'regor-header',
   template: `
      <a class="skip-link" href="#content" (click)="skipToContent($event)">Ugrás a tartalomra</a>
      <header class="app-header" [class.is-scrolled]="scrolled()">
         <regor-live-icon-flow />
         <div class="app-header-inner">
            <a
               class="app-brand"
               routerLink="/"
               aria-label="SPECT – kezdőlap"
               [class.app-brand-hidden]="sidebarOpen()"
               (click)="$event.stopPropagation()"
            >
               <regor-spect-logo id="logo" aria-hidden="true" />
            </a>
            <regor-header-ai class="app-header-ai" />
            <div class="app-header-actions">
               <div class="app-status">
                  <regor-backfill-status />
                  <regor-outdated-users-backfill-status />
               </div>
               <regor-live-stat-infobox class="app-live-stats" />
               <button
                  class="menu-toggle"
                  type="button"
                  id="sidebar-cls"
                  [class.is-open]="sidebarOpen()"
                  [attr.aria-expanded]="sidebarOpen()"
                  [attr.aria-label]="sidebarOpen() ? 'Menü bezárása' : 'Menü megnyitása'"
                  aria-controls="sidebar"
                  (click)="$event.stopPropagation(); toggleSidebar()"
               >
                  <span class="menu-toggle-bars" aria-hidden="true">
                     <span></span>
                     <span></span>
                     <span></span>
                  </span>
               </button>
            </div>
         </div>
      </header>
   `,
   styleUrls: ['./header.component.scss'],
   imports: [
      RouterLink,
      BackfillStatusComponent,
      HeaderAiComponent,
      OutdatedUsersBackfillStatusComponent,
      LiveIconFlowComponent,
      LiveStatInfoboxComponent,
      SpectLogoComponent,
   ],
})
export class HeaderComponent {
   // #region Properties (3)

   public readonly scrolled = signal(false);
   public readonly sidebarOpen = model(false);
   private readonly appScroll = inject(AppScrollService);

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {
      const destroyRef = inject(DestroyRef);
      // `#content` is rendered after the header, so subscribe once it is in the DOM.
      afterNextRender(() => {
         const subscription = this.appScroll
            .scroll$()
            .subscribe(() => this.scrolled.set(this.appScroll.scrollTop > SCROLLED_THRESHOLD_PX));
         destroyRef.onDestroy(() => subscription.unsubscribe());
      });
   }

   // #endregion Constructors (1)

   // #region Public Methods (2)

   /** Moves keyboard focus into the content, so Tab and the scroll keys continue from there. */
   public skipToContent(event: Event) {
      event.preventDefault();
      this.appScroll.element.focus();
   }

   public toggleSidebar() {
      this.sidebarOpen.update((open) => !open);
   }

   // #endregion Public Methods (2)
}
