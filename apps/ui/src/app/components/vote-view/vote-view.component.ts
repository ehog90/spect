import { Component, Input, OnInit } from '@angular/core';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { GlyphService } from '@services/glyph.service';
import { StringService } from '@services/string.service';
import { UserManagementService } from '@services/user-management.service';
import { UserStatusService } from '@services/user-status.service';
import { find } from 'lodash';
import { map } from 'rxjs/operators';

import { IVote, IWatchedForum } from './../../interfaces';

@Component({
  selector: 'regor-vote-view',
  templateUrl: './vote-view.component.html',
  styleUrls: ['./vote-view.component.scss']
})
export class VoteViewComponent implements OnInit {
  // #region Properties (2)

  @Input()
  public vote: IVote;
  public watchedForum: IWatchedForum;

  // #endregion Properties (2)

  // #region Constructors (1)

  constructor(
    public backendService: BackendService,
    public glyphService: GlyphService,
    private userManagementService: UserManagementService,
    userStatusHelperService: UserStatusService,
    private essentialDataService: EssentialDataService,
    public stringService: StringService
  ) {}

  // #endregion Constructors (1)

  // #region Public Methods (1)

  public ngOnInit() {
    this.essentialDataService
      .getEssentialData()
      .pipe(
        map((x) =>
          find(x.watchedForums, (f) => f.disqusID === this.vote.forumId)
        )
      )
      .subscribe((x) => {
        this.watchedForum = x;
      });
  }

  // #endregion Public Methods (1)
}
