import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IThread } from '@app/interfaces';
import { BackendService } from '@app/services/backend.service';
import { ObservableComponent } from '@components-base/observable.component';
import { maybe } from '@maybe/maybe';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { Subscription } from 'rxjs';
import { map } from 'rxjs/operators';

import { IChronologyView } from './../../interfaces';

@Component({
  selector: 'regor-thread-viewer',
  templateUrl: './thread-viewer.component.html',
  styleUrls: ['./thread-viewer.component.scss']
})
export class ThreadViewerComponent extends ObservableComponent
  implements OnInit {
  // #region Properties (3)

  public chronologyQuery: Subscription;
  public currentChronology: IChronologyView | null;
  public streamMonitor = createMonitor();

  // #endregion Properties (3)

  // #region Constructors (1)

  constructor(
    private router: Router,
    private activatedRoute: ActivatedRoute,
    private backendService: BackendService
  ) {
    super();
  }

  // #endregion Constructors (1)

  // #region Public Methods (4)

  public cleanChronology() {
    this.currentChronology = null;
  }

  public navigateToThread(thread: IThread) {
    this.router.navigate(['thread-viewer'], {
      queryParams: { threadId: thread.threadId }
    });
  }

  public ngOnInit() {
    const routeSubscription = this.activatedRoute.queryParams
      .pipe(map((qp) => qp.threadId))
      .subscribe((threadId) =>
        maybe(threadId)
          .do((t) => this.showThreadChronology(t))
          .orElseDo(() => this.cleanChronology())
      );
    this.addSubscription(routeSubscription);
  }

  public showThreadChronology(threadId: string) {
    maybe(this.chronologyQuery).do((s) => s.unsubscribe());
    this.chronologyQuery = this.backendService
      .getThreadCronology(threadId)
      .pipe(monitor(this.streamMonitor))
      .subscribe((c) => (this.currentChronology = c));
  }

  // #endregion Public Methods (4)
}
