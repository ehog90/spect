import {Component, OnInit} from '@angular/core';
import 'rxjs/add/operator/debounceTime';
import {BackendService} from '../services/backend.service';
import {IWatchRule} from '../interfaces';
import {Subject} from 'rxjs/Subject';
import {StatChartComponent} from '../stat-chart/stat-chart.component';

@Component({
  selector: 'regor-forum-stat',
  templateUrl: './forum-stat.component.html',
  styleUrls: ['./forum-stat.component.scss']
})
export class ForumStatComponent implements OnInit {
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

  constructor(private backendService: BackendService) {
    this.backendService.getWatchRules().subscribe(wr => this.watchRules = wr);
  }
  public ngOnInit() {
    StatChartComponent.dataLoaded.subscribe(watchRule => this.selectedWatchRule = watchRule);
  }
}
