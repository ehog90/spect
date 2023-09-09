import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IChronologyView } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { ThreadDataService } from '@services/data/thread-data.service';
import { Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { map } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-thread-view',
   templateUrl: './thread-view.component.html',
   styleUrls: ['./thread-view.component.scss'],
})
export class ThreadViewComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (3)

   public chronologyQuery: Subscription;
   public currentChronology: IChronologyView | null;
   public streamMonitor = createMonitor();
   public threadId: string;

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(
      private activatedRoute: ActivatedRoute,
      private threadDataService: ThreadDataService,
   ) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public cleanChronology() {
      this.currentChronology = null;
   }

   public ngOnInit() {
      this.activatedRoute.queryParams
         .pipe(
            map((qp) => qp.threadId),
            this.addAsDisposable(),
         )
         .subscribe((threadId) => {
            if (threadId) {
               this.threadId = threadId;
               this.showThreadChronology(threadId);
            } else {
               this.cleanChronology();
            }
         });
   }

   public showThreadChronology(threadId: string) {
      this.chronologyQuery?.unsubscribe();
      this.chronologyQuery = this.threadDataService
         .getThreadCronology(threadId)
         .pipe(monitor(this.streamMonitor))
         .subscribe((c) => (this.currentChronology = c));
   }

   // #endregion Public Methods (3)
}
