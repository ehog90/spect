import {Component, OnInit} from '@angular/core';
import {BsModalRef} from "ngx-bootstrap";
import {IComment} from "../../interfaces";
import {createMonitor, monitor} from "../../rx-extensions";
import {BackendService} from "../../services";

@Component({
  selector: 'regor-comment-result-dialog',
  templateUrl: './comment-result-dialog.component.html',
  styleUrls: ['./comment-result-dialog.component.scss']
})
export class CommentResultDialogComponent {

  public comments: IComment[];
  public time: number;
  public streamMonitor = createMonitor();

  constructor(public bsModalRef: BsModalRef,
              private backendService: BackendService) {
  }

  public displayComments(userId: string, time: number, forumId?: string) {
    this.time = time;
    this.backendService.getCommentsForUserAndHour(userId, time, forumId)
      .pipe(
        monitor(this.streamMonitor)
      )
      .subscribe(comments => {
        this.comments = comments;
      });
  }

}
