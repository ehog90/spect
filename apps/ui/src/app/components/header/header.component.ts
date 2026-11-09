import { Component, model, output } from '@angular/core';
import { BackfillStatusComponent } from '../backfill-status/backfill-status.component';
import { OutdatedUsersBackfillStatusComponent } from '../outdated-users-backfill-status/outdated-users-backfill-status.component';
import { LiveIconFlowComponent } from '../live-icon-flow/live-icon-flow.component';
import { LiveStatInfoboxComponent } from '../live-stat-infobox/live-stat-infobox.component';
import { SpectLogoComponent } from '../spect-logo/spect-logo.component';

@Component({
   selector: 'regor-header',
   template: `
      <nav class="app-navbar">
         <regor-live-icon-flow />
         <div class="app-navbar-inner">
            <a
               class="app-brand"
               [class.app-brand-hidden]="sidebarOpen()"
               (click)="$event.stopPropagation(); brandClick.emit()"
            >
               <regor-spect-logo id="logo" />
            </a>
            <div class="app-navbar-right">
               <regor-backfill-status />
               <regor-outdated-users-backfill-status />
               <div class="app-live-stats app-live-stats-mobile">
                  <regor-live-stat-infobox />
               </div>
               <div class="app-live-stats app-live-stats-desktop">
                  <regor-live-stat-infobox />
               </div>
               <button
                  class="hamburger-menu"
                  type="button"
                  id="sidebar-cls"
                  (click)="$event.stopPropagation(); toggleSidebar()"
                  [attr.aria-expanded]="sidebarOpen()"
                  aria-controls="sidebar"
                  aria-label="Menü"
               >
                  <svg viewBox="0 0 24 24" class="hamburger" xmlns="http://www.w3.org/2000/svg">
                     <g clip-path="url(#clip0_429_11066)">
                        <path
                           d="M3 6.00092H21M3 12.0009H21M3 18.0009H21"
                           stroke="currentColor"
                           stroke-width="2.5"
                           stroke-linecap="round"
                           stroke-linejoin="round"
                        />
                     </g>
                     <defs>
                        <clipPath id="clip0_429_11066">
                           <rect width="24" height="24" fill="white" transform="translate(0 0.000915527)" />
                        </clipPath>
                     </defs>
                  </svg>
               </button>
            </div>
         </div>
      </nav>
   `,
   styleUrls: ['./header.component.scss'],
   imports: [
      BackfillStatusComponent,
      OutdatedUsersBackfillStatusComponent,
      LiveIconFlowComponent,
      LiveStatInfoboxComponent,
      SpectLogoComponent,
   ],
})
export class HeaderComponent {
   // #region Properties (2)

   public readonly brandClick = output<void>();
   public readonly sidebarOpen = model(false);

   // #endregion Properties (2)

   // #region Public Methods (1)

   public toggleSidebar() {
      this.sidebarOpen.update((open) => !open);
   }

   // #endregion Public Methods (1)
}
