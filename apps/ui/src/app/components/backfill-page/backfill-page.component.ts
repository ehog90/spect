import { Component, OnInit } from '@angular/core';
import { IBackfillResult } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { CommentBackfillDataService } from '@services/data/comment-backfill-data.service';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-backfill-page',
   templateUrl: './backfill-page.component.html',
   styleUrls: ['./backfill-page.component.scss'],
})
export class BackfillPageComponent extends Mixin(WithDispose) implements OnInit {
   public streamMonitor = createMonitor();
   public hours = 10;
   public backfillResult: IBackfillResult | null = null;
   constructor(private readonly commentBackfillDataService: CommentBackfillDataService) {
      super();
   }

   public ngOnInit(): void {}

   public initiateBackfill() {
      this.commentBackfillDataService
         .backfillCommentsAsync(this.hours)
         .pipe(this.addAsDisposable(), monitor(this.streamMonitor))
         .subscribe((result) => (this.backfillResult = result));
   }
}
