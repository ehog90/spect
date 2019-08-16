import { Component } from '@angular/core';
import { IComment } from '@app/interfaces';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';
import { BsModalRef } from 'ngx-bootstrap';

export type CommentsSource = 'USER' | 'LABEL';

@Component({
  selector: 'regor-comment-result-dialog',
  templateUrl: './comment-result-dialog.component.html',
  styleUrls: ['./comment-result-dialog.component.scss']
})
export class CommentResultDialogComponent {
  // #region Properties (4)

  public comments: IComment[];
  public streamMonitor = createMonitor();
  public time: number;
  public userId!: string;

  // #endregion Properties (4)

  // #region Constructors (1)

  constructor(
    public bsModalRef: BsModalRef,
    private backendService: BackendService
  ) {}

  // #endregion Constructors (1)

  // #region Public Methods (1)

  public displayComments(
    userIdOrLabel: string,
    time: number,
    source: CommentsSource,
    forumId?: string
  ) {
    this.time = time;
    this.userId = source === 'USER' ? userIdOrLabel : null;
    const backendSource =
      source === 'USER'
        ? this.backendService.getCommentsForUserAndHour(
            userIdOrLabel,
            time,
            forumId
          )
        : this.backendService.getCommentsForLabelUsersAndHour(
            userIdOrLabel,
            time,
            forumId
          );
    backendSource.pipe(monitor(this.streamMonitor)).subscribe((comments) => {
      this.comments = comments;
    });
  }

  // #endregion Public Methods (1)
}
