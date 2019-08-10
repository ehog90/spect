import { Component, OnInit } from "@angular/core";
import { Router } from "@angular/router";
import { ActivatedRoute } from "@angular/router";
import { IThread } from "@app/interfaces";
import { BackendService } from "@app/services/backend.service";
import { ObservableComponent } from "@components-base/observable.component";
import { maybe } from "@maybe/maybe";
import { createMonitor, monitor } from "@rx/stream-monitor";
import { Subscription } from "rxjs";
import { map } from "rxjs/operators";
import { IChronologyView } from "./../../interfaces";

@Component({
  selector: "regor-thread-viewer",
  templateUrl: "./thread-viewer.component.html",
  styleUrls: ["./thread-viewer.component.scss"]
})
export class ThreadViewerComponent extends ObservableComponent
  implements OnInit {
  public currentChronology: IChronologyView | null;
  public streamMonitor = createMonitor();
  public chronologyQuery: Subscription;

  constructor(
    private router: Router,
    private activatedRoute: ActivatedRoute,
    private backendService: BackendService
  ) {
    super();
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

  public navigateToThread(thread: IThread) {
    this.router.navigate(["thread-viewer"], {
      queryParams: { threadId: thread.threadId }
    });
  }

  public showThreadChronology(threadId: string) {
    maybe(this.chronologyQuery).do((s) => s.unsubscribe());
    this.chronologyQuery = this.backendService
      .getThreadCronology(threadId)
      .pipe(monitor(this.streamMonitor))
      .subscribe((c) => (this.currentChronology = c));
  }

  public cleanChronology() {
    this.currentChronology = null;
  }
}
