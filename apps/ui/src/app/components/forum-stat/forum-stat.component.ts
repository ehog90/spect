import {Component, OnInit} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {Subject} from 'rxjs';
import {ObservableComponent} from '../../components-base';
import {IComment, IWatchRule} from '../../interfaces';
import {createMonitor, monitor} from '../../rx-extensions';
import {BackendService, LocalPersistenceService} from '../../services';
import {ChartType} from "../../types";
import {StatChartComponent} from '../stat-chart/stat-chart.component';

@Component({
  selector: 'regor-forum-stat',
  templateUrl: './forum-stat.component.html',
  styleUrls: ['./forum-stat.component.scss']
})
export class ForumStatComponent extends ObservableComponent implements OnInit {
  public comments: IComment[] = [];
  public watchRuleSlug: string;
  public commentsLoaded: boolean;
  public highlights: string[] | null;
  public commentsTitle: string;
  public streamMonitor = createMonitor();

  public get resolution() {
    return StatChartComponent.resolution;
  }

  public set resolution(value: number) {
    StatChartComponent.resolution = value;
  }

  public get resolutionChanged(): Subject<number> {
    return StatChartComponent.resolutionChanged;
  }

  public get selectedWatchRuleTitle() {
    if (this.selectedWatchRule === undefined) {
      return null;
    }
    if (this.selectedWatchRule == null) {
      return 'Összes komment';
    }
    return this.selectedWatchRule.name;
  }

  public selectedWatchRule: IWatchRule;
  public watchRules: IWatchRule[] = [];

  constructor(private activatedRoute: ActivatedRoute,
              private backendService: BackendService,
              public persistenceService: LocalPersistenceService) {
    super();
    this.backendService.getWatchRules().subscribe(wr => this.watchRules = wr);
    StatChartComponent.dataLoaded.subscribe(x => {
      if (x != null) {
        this.highlights = x.matchRules;
      }
    });
  }

  public ngOnInit() {
    StatChartComponent.dataLoaded.subscribe(watchRule => this.selectedWatchRule = watchRule);
    this.addSubscription(this.activatedRoute.params.subscribe(params => {
      this.watchRuleSlug = params['slug'];
      this.comments = [];
      this.commentsLoaded = false;
    }));
  }

  public loadLastComments() {
    this.comments = [];
    this.backendService.getCommentsForWatchRule(this.watchRuleSlug)
      .pipe(monitor(this.streamMonitor))
      .subscribe(comments => {
      this.comments = comments;
      this.commentsLoaded = true;
      this.commentsTitle = 'Utolsó 100 komment az elmúlt két hétben';
    });
  }

  public changeChartType() {
    this.persistenceService.chartType = this.persistenceService.chartType === ChartType.Area ? ChartType.Line : ChartType.Area;
  }

  public changeChartHours() {
    this.persistenceService.chartHours = this.persistenceService.chartHours === 24 ? (24 * 7) : 24;
  }
}
