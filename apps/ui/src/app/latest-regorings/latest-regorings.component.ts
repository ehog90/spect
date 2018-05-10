import {Component, OnInit} from '@angular/core';
import {BackendService} from '../services/backend.service';
import {IWatchedEntity} from '../interfaces';
import {forumHasGlyph} from '../constants/glyph-helper';
import {MessagingService} from '../messaging.service';

@Component({
  selector: 'app-latest-regorings',
  templateUrl: './latest-regorings.component.html',
  styleUrls: ['./latest-regorings.component.scss']
})
export class LatestRegoringsComponent implements OnInit {
  public forums: IWatchedEntity[];
  constructor(private backendService: BackendService, private messagingService: MessagingService) {
  }

  public forumHasGlyph = forumHasGlyph;

  public ngOnInit() {
    this.backendService.getWatchedForums().subscribe(forums => this.forums = forums);
  }
}
