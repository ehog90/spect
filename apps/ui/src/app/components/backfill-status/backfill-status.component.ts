import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { backfillPercent, isBackfillRunning } from '@helpers/backfill-progress.helper';
import { LiveDataService } from '@services/live-data.service';

@Component({
   selector: 'regor-backfill-status',
   template: `
      @if (visible()) {
         <a
            class="bst-pill"
            [class.is-running]="running()"
            [class.is-failed]="failed()"
            [routerLink]="['/backfill']"
            [title]="tooltip()"
            [attr.aria-label]="tooltip()"
         >
            <span class="bst-dot"></span>
            <span class="bst-label">{{ label() }}</span>
         </a>
      }
   `,
   styleUrls: ['./backfill-status.component.scss'],
   imports: [RouterLink],
})
export class BackfillStatusComponent implements OnInit {
   private readonly liveDataService = inject(LiveDataService);
   private readonly progress = this.liveDataService.backfillProgress;

   public readonly running = computed(() => isBackfillRunning(this.progress()));
   public readonly failed = computed(() => this.progress()?.status === 'failed');
   public readonly visible = computed(() => this.running() || this.failed());

   public readonly label = computed(() => {
      if (this.failed()) {
         return 'Hiba';
      }
      const progress = this.progress();
      return progress?.forumsTotal ? `${progress.forumsCompleted}/${progress.forumsTotal}` : 'Indítás…';
   });

   public readonly tooltip = computed(() => {
      if (this.failed()) {
         return 'Visszatöltés sikertelen';
      }
      const progress = this.progress();
      return `Visszatöltés folyamatban: ${backfillPercent(progress)}% (${progress?.totalComments ?? 0} komment)`;
   });

   public ngOnInit() {
      this.liveDataService.startBackfillProgress();
   }
}
