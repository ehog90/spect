import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
   isOutdatedUsersBackfillRunning,
   outdatedUsersBackfillPercent,
} from '@helpers/backfill-progress.helper';
import { LiveDataService } from '@services/live-data.service';

@Component({
   selector: 'regor-outdated-users-backfill-status',
   template: `
      @if (running()) {
         <a
            class="oubs-pill"
            [routerLink]="['/backfill']"
            [title]="tooltip()"
            [attr.aria-label]="tooltip()"
         >
            <fa-icon class="oubs-icon" [icon]="['fas', 'user-clock']" />
            <span class="oubs-label">{{ label() }}</span>
         </a>
      }
   `,
   styleUrls: ['./outdated-users-backfill-status.component.scss'],
   imports: [RouterLink, FaIconComponent],
})
export class OutdatedUsersBackfillStatusComponent implements OnInit {
   private readonly liveDataService = inject(LiveDataService);
   private readonly progress = this.liveDataService.outdatedUsersBackfillProgress;

   public readonly running = computed(() => isOutdatedUsersBackfillRunning(this.progress()));

   public readonly label = computed(() => {
      const progress = this.progress();
      if (progress?.status === 'counting') {
         return 'Számlálás…';
      }
      return progress?.total ? `${progress.processed}/${progress.total}` : 'Indítás…';
   });

   public readonly tooltip = computed(() => {
      const progress = this.progress();
      return `Felhasználói adatok visszatöltése (automatikus): ${outdatedUsersBackfillPercent(progress)}% (${progress?.updated ?? 0} frissítve, ${progress?.failed ?? 0} sikertelen)`;
   });

   public ngOnInit() {
      this.liveDataService.startOutdatedUsersBackfillProgress();
   }
}
