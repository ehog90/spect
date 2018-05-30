import {Component, OnInit} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {ISavedComment} from '../../interfaces';
import {BackendService} from '../../services/backend.service';
import {StatChartComponent} from '../stat-chart/stat-chart.component';

@Component({
  selector: 'regor-stat-for-watch-rule',
  templateUrl: './stat-for-watch-rule.component.html',
  styleUrls: ['./stat-for-watch-rule.component.scss']
})
export class StatForWatchRuleComponent implements OnInit {
  public isBusy = false;
  public watchRuleSlug: string;
  public commentsLoaded: boolean;
  public commentsTitle: string;
  public comments: ISavedComment[] = [];
  public highlights: string[] | null;

  constructor(private activatedRoute: ActivatedRoute, private backendService: BackendService) {
    StatChartComponent.dataLoaded.subscribe(x => {
      if (x != null) {
        this.highlights = x.matchRules;
      }
    });
  }

  public ngOnInit() {
    this.activatedRoute.params.subscribe(params => {
      this.watchRuleSlug = params['slug'];
      this.comments = [];
      this.commentsLoaded = false;
    });
  }
  public loadLastComments() {
    this.isBusy = true;
    this.comments = [];
    this.backendService.getCommentsForWatchRule(this.watchRuleSlug).subscribe(comments => {
      this.comments = comments;
      this.commentsLoaded = true;
      this.commentsTitle = 'Utolsó 100 komment az elmúlt két hétben';
      this.isBusy = false;
    });
  }

}
