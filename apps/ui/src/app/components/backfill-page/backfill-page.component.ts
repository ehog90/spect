import { Component } from '@angular/core';
import { IBackfillResult } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { CommentBackfillDataService } from '@services/data/comment-backfill-data.service';
import { createMonitor, monitor } from 'rxjs-stream-monitor';

@Component({
   selector: 'regor-backfill-page',
   templateUrl: './backfill-page.component.html',
   styleUrls: ['./backfill-page.component.scss'],
})
@UntilDestroy()
export class BackfillPageComponent {
   public streamMonitor = createMonitor();
   public hours = 10;
   public backfillResult: IBackfillResult | null = null;
   constructor(private readonly commentBackfillDataService: CommentBackfillDataService) {}

   public initiateBackfill() {
      this.commentBackfillDataService
         .backfillCommentsAsync(this.hours)
         .pipe(untilDestroyed(this), monitor(this.streamMonitor))
         .subscribe((result) => (this.backfillResult = result));
   }
}
