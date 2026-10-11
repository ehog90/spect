import { Component, inject } from '@angular/core';
import { IBackfillResult } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { CommentBackfillDataService } from '@services/data/comment-backfill-data.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';
import { FormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ForumBadgeComponent } from '../forum-badge/forum-badge.component';

@Component({
   selector: 'regor-backfill-page',
   template: `
      <h3 class="text-primary">Kommentek visszatöltése</h3>
      <div class="card bg-dark text-primary mb-4">
         <div class="card-header">
            <h5>Visszatöltés</h5>
         </div>
         <div class="card-body">
            @if (streamMonitor().isActive) {
               <regor-loading-decorator [streamMonitor]="streamMonitor()" />
            }
            @if (!streamMonitor().isActive) {
               <div class="flex flex-wrap -mx-3 mb-2 md:mb-4">
                  <div class="w-full md:w-1/3 px-3 flex items-center">Elmúlt adott óraszám</div>
                  <div class="w-full md:w-2/3 px-3 flex">
                     <div class="input-group spect-input">
                        <input
                           type="number"
                           class="form-control form-control-lg empty spect-input"
                           [(ngModel)]="hours"
                        />
                        <span class="input-group-text lg:text-center search" (click)="initiateBackfill()">
                           <fa-icon [icon]="['fas', 'download']" class="pl-2 pr-2" />
                        </span>
                     </div>
                  </div>
               </div>
            }
            @if (backfillResult && !streamMonitor().isActive) {
               <div class="flex flex-wrap -mx-3">
                  <div class="w-full px-3 flex flex-wrap">
                     @for (backfilled of backfillResult.backfilled; track backfilled) {
                        <regor-forum-badge
                           [hideActions]="true"
                           [forumId]="backfilled.forumId"
                           [textToAppend]="backfilled.count"
                        />
                     }
                  </div>
               </div>
            }
         </div>
      </div>
   `,
   styleUrls: ['./backfill-page.component.scss'],
   imports: [LoadingDecoratorComponent, FormsModule, FaIconComponent, ForumBadgeComponent],
})
@UntilDestroy()
export class BackfillPageComponent {
   private readonly commentBackfillDataService = inject(CommentBackfillDataService);

   public streamMonitor = createMonitorSignal();
   public hours = 10;
   public backfillResult: IBackfillResult | null = null;

   constructor() {}

   public initiateBackfill() {
      this.commentBackfillDataService
         .backfillCommentsAsync(this.hours)
         .pipe(untilDestroyed(this), monitorSignal(this.streamMonitor))
         .subscribe((result) => (this.backfillResult = result));
   }
}
