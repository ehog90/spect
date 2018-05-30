import {Component, OnInit} from '@angular/core';
import {IWatchedEntity} from '../../interfaces';
import {BackendService} from '../../services/backend.service';

@Component({
  selector: 'regor-latest-regorings',
  templateUrl: './latest-regorings.component.html',
  styleUrls: ['./latest-regorings.component.scss']
})
export class LatestRegoringsComponent implements OnInit {
  public forums: IWatchedEntity[];

  constructor(private backendService: BackendService) {
  }

  public ngOnInit() {
    this.backendService.getWatchedForums().subscribe(forums => this.forums = forums);
  }
}
