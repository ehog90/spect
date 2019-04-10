import { Component } from "@angular/core";
import { IComment } from "@app/interfaces";
import { createMonitor, monitor } from "@rx/stream-monitor";
import { BackendService } from "@services/backend.service";
import { BsModalRef } from "ngx-bootstrap";


export type CommentsSource = 'USER' | 'LABEL';

@Component({
  selector: 'regor-comment-result-dialog',
  templateUrl: './comment-result-dialog.component.html',
  styleUrls: ['./comment-result-dialog.component.scss']
})
export class CommentResultDialogComponent {

  public comments: IComment[];
  public time: number;
  public userId!: string;
  public streamMonitor = createMonitor();

  constructor(public bsModalRef: BsModalRef,
              private backendService: BackendService) {
  }

  public displayComments(userIdOrLabel: string, time: number, source: CommentsSource, forumId?: string) {
    this.time = time;
    this.userId = source === 'USER' ? userIdOrLabel : null;
    const backendSource = source === 'USER' ?
     this.backendService.getCommentsForUserAndHour(userIdOrLabel, time, forumId) :
     this.backendService.getCommentsForLabelUsersAndHour(userIdOrLabel, time, forumId);
     backendSource
      .pipe(
        monitor(this.streamMonitor)
      )
      .subscribe(comments => {
        this.comments = comments;
      });
  }


}
