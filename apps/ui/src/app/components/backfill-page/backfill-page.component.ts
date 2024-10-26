import { Component, inject } from '@angular/core';
import { IBackfillResult } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { CommentBackfillDataService } from '@services/data/comment-backfill-data.service';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';
import { FormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ForumBadgeComponent } from '../forum-badge/forum-badge.component';

@Component({
   selector: 'regor-backfill-page',
   template: `
      <h3 class="text-primary">Kommentek visszatöltése</h3>
      <div class="card bg-dark text-primary mb-3">
         <div class="card-header">
            <h5>Visszatöltés</h5>
         </div>
         <div class="card-body">
            @if (streamMonitor.isActive) {
               <regor-loading-decorator [streamMonitor]="streamMonitor"> </regor-loading-decorator>
            }
            @if (!streamMonitor.isActive) {
               <div class="row mb-2 mb-md-3">
                  <div class="col-12 col-md-4 d-flex align-items-center">Elmúlt adott óraszám</div>
                  <div class="col-12 col-md-8 d-flex">
                     <div class="input-group spect-input">
                        <input
                           type="number"
                           class="form-control form-control-lg empty spect-input"
                           [(ngModel)]="hours"
                        />
                        <span class="input-group-text text-lg-center search" (click)="initiateBackfill()">
                           <fa-icon [icon]="['fas', 'download']" class="ps-2 pe-2"></fa-icon>
                        </span>
                     </div>
                  </div>
               </div>
            }
            @if (backfillResult && !streamMonitor.isActive) {
               <div class="row">
                  <div class="col-12 d-flex flex-wrap">
                     @for (backfilled of backfillResult.backfilled; track backfilled) {
                        <regor-forum-badge
                           [hideActions]="true"
                           [forumId]="backfilled.forumId"
                           [textToAppend]="backfilled.count"
                        >
                        </regor-forum-badge>
                     }
                  </div>
               </div>
            }
         </div>
      </div>
   `,
   styleUrls: ['./backfill-page.component.scss'],
   standalone: true,
   imports: [LoadingDecoratorComponent, FormsModule, FaIconComponent, ForumBadgeComponent],
})
@UntilDestroy()
export class BackfillPageComponent {
   private readonly commentBackfillDataService = inject(CommentBackfillDataService);

   public streamMonitor = createMonitor();
   public hours = 10;
   public backfillResult: IBackfillResult | null = null;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);
   constructor() {}

   public initiateBackfill() {
      this.commentBackfillDataService
         .backfillCommentsAsync(this.hours)
         .pipe(untilDestroyed(this), monitor(this.streamMonitor))
         .subscribe((result) => (this.backfillResult = result));
   }
}
