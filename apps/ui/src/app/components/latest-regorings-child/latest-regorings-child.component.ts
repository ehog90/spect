import { Component, OnInit } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { forkJoin } from "rxjs";

import { IComment } from "../../interfaces";
import { createMonitor, monitor } from "../../rx-extensions";
import { BackendService } from "../../services";

@Component({
  selector: "regor-latest-regorings-child",
  templateUrl: "./latest-regorings-child.component.html",
  styleUrls: ["./latest-regorings-child.component.scss"]
})
export class LatestRegoringsChildComponent implements OnInit {
  public latestRegorings: IComment[];
  public streamMonitor = createMonitor();
  public offset = 0;
  public limit = 0;
  public hasMoreResults = false;
  public forumId: string = null;
  // TODO: Create a backend service for this.
  public regorHighlights = [];

  constructor(
    private backendService: BackendService,
    private activatedRoute: ActivatedRoute
  ) {}

  public ngOnInit() {
    this.activatedRoute.params.subscribe((params) => {
      this.hasMoreResults = true;
      this.limit = 100;
      this.offset = 0;
      this.latestRegorings = [];
      this.forumId = params["forumId"];
      this.backendService
        .getEssentialData()
        .pipe(monitor(this.streamMonitor))
        .subscribe((essentialData) => {
          this.regorHighlights = essentialData.regorAllTokens;
          this.getRegorings();
        });
    });
  }

  public incrementOffset() {
    this.offset += this.limit;
  }

  public getRegorings() {
    return this.backendService
      .getLastRegorings(this.forumId, this.limit, this.offset)
      .pipe(monitor(this.streamMonitor))
      .subscribe((regorings) => {
        this.hasMoreResults = regorings.length === this.limit;
        this.latestRegorings.push(...regorings);
      });
  }
}
