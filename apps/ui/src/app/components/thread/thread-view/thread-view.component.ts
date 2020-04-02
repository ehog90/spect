import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IChronologyView } from '@app/interfaces';
import { ObservableComponent } from '@components-base/observable.component';
import { maybe } from '@maybe/maybe';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { ThreadDataService } from '@services/data/thread-data.service';
import { Subscription } from 'rxjs';
import { map } from 'rxjs/operators';

@Component({
   selector: 'regor-thread-view',
   templateUrl: './thread-view.component.html',
   styleUrls: ['./thread-view.component.scss']
})
export class ThreadViewComponent extends ObservableComponent implements OnInit {
   // #region Properties (3)

   public chronologyQuery: Subscription;
   public currentChronology: IChronologyView | null;
   public streamMonitor = createMonitor();
   public threadId: string;

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(private activatedRoute: ActivatedRoute, private threadDataService: ThreadDataService) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public cleanChronology() {
      this.currentChronology = null;
   }

   public ngOnInit() {
      const routeSubscription = this.activatedRoute.queryParams
         .pipe(map(qp => qp.threadId))
         .subscribe(threadId =>
            maybe(threadId)
               .do(t => {
                  this.threadId = threadId;
                  this.showThreadChronology(t);
               })
               .orElseDo(() => this.cleanChronology())
         );
      this.addSubscription(routeSubscription);
   }

   public showThreadChronology(threadId: string) {
      maybe(this.chronologyQuery).do(s => s.unsubscribe());
      this.chronologyQuery = this.threadDataService
         .getThreadCronology(threadId)
         .pipe(monitor(this.streamMonitor))
         .subscribe(c => (this.currentChronology = c));
   }

   // #endregion Public Methods (3)
}
