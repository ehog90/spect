import {Component, OnInit} from '@angular/core';
import {forumHasGlyph} from '../../constants/glyph-helper';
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

  public forumHasGlyph = forumHasGlyph;

  public ngOnInit() {
    this.backendService.getWatchedForums().subscribe(forums => this.forums = forums);
  }
}
