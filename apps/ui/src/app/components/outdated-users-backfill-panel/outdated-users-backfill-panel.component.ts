import { Component, computed, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
   isOutdatedUsersBackfillRunning,
   outdatedUsersBackfillPercent,
} from '@helpers/backfill-progress.helper';
import { OutdatedUsersBackfillProgressMessage } from '@app/types/backfill.type';

@Component({
   selector: 'regor-outdated-users-backfill-panel',
   template: `
      <section class="oub-section" [class.is-running]="running()" aria-live="polite">
         <h5 class="oub-title">
            <fa-icon [icon]="['fas', 'user-clock']" />Felhasználói adatok visszatöltése
         </h5>
         <p class="oub-note">Időzítve, automatikusan fut – nem felhasználó indítja.</p>
         <div class="oub-header">
            <span class="oub-pill">
               <span class="oub-dot"></span>
               {{ statusLabel() }}
            </span>
            <span class="oub-meta">{{ progress().updatedAt | date: 'yyyy-MM-dd HH:mm:ss' }}</span>
         </div>
         <div
            class="oub-progress"
            role="progressbar"
            aria-label="Felhasználói adatok visszatöltésének állapota"
            [attr.aria-valuenow]="percent()"
            aria-valuemin="0"
            aria-valuemax="100"
         >
            <div
               class="oub-progress-fill"
               [class.is-indeterminate]="!progress().total && running()"
               [style.width.%]="percent()"
            ></div>
         </div>
         <div class="oub-stats">
            <div class="oub-stat">
               <span class="oub-stat-value">{{ progress().processed }}/{{ progress().total ?? '—' }}</span>
               <span class="oub-stat-label">feldolgozva</span>
            </div>
            <div class="oub-stat">
               <span class="oub-stat-value">{{ progress().updated }}</span>
               <span class="oub-stat-label">frissítve</span>
            </div>
            <div class="oub-stat">
               <span class="oub-stat-value">{{ progress().failed }}</span>
               <span class="oub-stat-label">sikertelen</span>
            </div>
            <div class="oub-stat">
               <span class="oub-stat-value">{{ progress().startedAt | date: 'HH:mm' }}</span>
               <span class="oub-stat-label">indítva</span>
            </div>
         </div>
      </section>
   `,
   styleUrls: ['./outdated-users-backfill-panel.component.scss'],
   imports: [FaIconComponent, DatePipe],
})
export class OutdatedUsersBackfillPanelComponent {
   public readonly progress = input.required<OutdatedUsersBackfillProgressMessage>();
   public readonly running = computed(() => isOutdatedUsersBackfillRunning(this.progress()));
   public readonly percent = computed(() => outdatedUsersBackfillPercent(this.progress()));
   public readonly statusLabel = computed(() => {
      switch (this.progress().status) {
         case 'counting':
            return 'Számlálás';
         case 'started':
            return 'Indítás';
         case 'in_progress':
            return 'Folyamatban';
         case 'completed':
            return 'Kész';
         default:
            return '';
      }
   });
}
