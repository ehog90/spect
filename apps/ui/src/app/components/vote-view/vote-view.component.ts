import { Component, Input, OnInit } from '@angular/core';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';
import { CommentDataService } from '@services/data/comment-data.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { GlyphService } from '@services/glyph.service';
import { StringService } from '@services/string.service';
import { UserStatusService } from '@services/user-status.service';
import { forkJoin } from 'rxjs';

import { IComment, IUser, IVote } from './../../interfaces';

@Component({
  selector: 'regor-vote-view',
  templateUrl: './vote-view.component.html',
  styleUrls: ['./vote-view.component.scss']
})
export class VoteViewComponent implements OnInit {
  // #region Properties (2)

  @Input()
  public vote: IVote;

  public comment: IComment;

  public streamMonitor = createMonitor();
  public userData: IUser;

  // #endregion Properties (2)

  // #region Constructors (1)

  constructor(
    public backendService: BackendService,
    public glyphService: GlyphService,
    private commentDataService: CommentDataService,
    userStatusHelperService: UserStatusService,
    private essentialDataService: EssentialDataService,
    public stringService: StringService,
    public userDataService: UserDataService
  ) {}

  // #endregion Constructors (1)

  // #region Public Methods (1)

  public ngOnInit() {
    const userInfoObservable = this.userDataService.getUserData(this.vote.voterUserId, false, false, false);
    const commentObservable = this.commentDataService.getCommentById(this.vote.commentId);

    forkJoin([userInfoObservable, commentObservable])
      .pipe(monitor(this.streamMonitor))
      .subscribe(([userData, comment]) => {
        this.comment = comment;
        this.userData = userData;
      });
  }

  // #endregion Public Methods (1)
}
