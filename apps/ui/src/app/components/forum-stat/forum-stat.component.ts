import { AfterContentInit, Component, ViewChild } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { IComment, IWatchRule } from "@app/interfaces";
import { ChartType } from "@app/types";
import { ObservableComponent } from "@components-base/observable.component";
import { maybe } from "@maybe/maybe";
import { createMonitor, monitor } from "@rx/stream-monitor";
import { BackendService } from "@services/backend.service";
import { LocalPersistenceService } from "@services/local-persistence.service";
import { StatChartComponent } from "../stat-chart/stat-chart.component";


@Component({
  selector: "regor-forum-stat",
  templateUrl: "./forum-stat.component.html",
  styleUrls: ["./forum-stat.component.scss"]
})
export class ForumStatComponent extends ObservableComponent
  implements AfterContentInit {
  public comments: IComment[] = [];
  public watchRuleSlug: string;
  public commentsLoaded: boolean;
  public highlights: string[] | null;
  public commentsTitle: string;
  public streamMonitor = createMonitor();

  @ViewChild("statChartComponent", {static: true})
  public statChartComponent: StatChartComponent;

  public get selectedWatchRuleTitle() {
    if (this.selectedWatchRule === undefined) {
      return null;
    }
    if (this.selectedWatchRule == null) {
      return "Összes komment";
    }
    return this.selectedWatchRule.name;
  }

  public selectedWatchRule: IWatchRule;
  public watchRules: IWatchRule[] = [];

  constructor(
    private activatedRoute: ActivatedRoute,
    private backendService: BackendService,
    public persistenceService: LocalPersistenceService
  ) {
    super();
    this.backendService
      .getWatchRules()
      .subscribe((wr) => (this.watchRules = wr));
  }

  public ngAfterContentInit() {
    const dataLoadedSubscription = this.statChartComponent.dataLoaded.subscribe(
      (x) =>
        maybe(x).do((watchRule) => (this.highlights = watchRule.matchRules))
    );
    const watchRuleDataLoaded = this.statChartComponent.dataLoaded.subscribe(
      (watchRule) => (this.selectedWatchRule = watchRule)
    );
    const routeParamsSubscription = this.activatedRoute.params.subscribe(
      (params) => {
        this.watchRuleSlug = params["slug"];
        this.comments = [];
        this.commentsLoaded = false;
      }
    );
    this.addSubscription(
      watchRuleDataLoaded,
      routeParamsSubscription,
      dataLoadedSubscription
    );
  }

  public loadLastComments() {
    this.comments = [];
    this.backendService
      .getCommentsForWatchRule(this.watchRuleSlug)
      .pipe(monitor(this.streamMonitor))
      .subscribe((comments) => {
        this.comments = comments;
        this.commentsLoaded = true;
        this.commentsTitle = "Utolsó 100 komment az elmúlt két hétben";
      });
  }

  public changeChartType() {
    this.persistenceService.chartType =
      this.persistenceService.chartType === ChartType.Area
        ? ChartType.Line
        : ChartType.Area;
  }

  public changeChartHours() {
    this.persistenceService.chartHours =
      this.persistenceService.chartHours === 24 ? 24 * 7 : 24;
  }
}
