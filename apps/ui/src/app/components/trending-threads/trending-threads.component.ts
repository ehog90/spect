import {Component, OnInit} from '@angular/core';
import {ITrendingThread} from '../../interfaces';
import {BackendService, StringService} from '../../services';

@Component({
  selector: 'regor-trending-threads',
  templateUrl: './trending-threads.component.html',
  styleUrls: ['./trending-threads.component.scss']
})
export class TrendingThreadsComponent implements OnInit {
  public isBusy = false;
  public trendingThreads: ITrendingThread[] = [];

  constructor(private backendService: BackendService, public stringService: StringService) {
  }

  public ngOnInit() {
    this.getTrendingThreads();
  }

  public getTrendingThreads() {
    this.isBusy = true;
    this.trendingThreads = [];
    this.backendService.getTrendingThreads().subscribe(t => {
      this.isBusy = false;
      this.trendingThreads = t;
    });
  }

}
