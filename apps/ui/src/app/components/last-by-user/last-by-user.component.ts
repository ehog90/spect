import { Component, Input, OnInit } from '@angular/core';
import { IComment } from '@app/interfaces';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { CommentDataService } from '@services/data/comment-data.service';

@Component({
  selector: 'regor-last-by-user',
  templateUrl: './last-by-user.component.html',
  styleUrls: ['./last-by-user.component.scss']
})
export class LastByUserComponent implements OnInit {
  @Input()
  public userId: string;
  public streamMonitor = createMonitor();
  public comments: IComment[];

  constructor(private commentDataService: CommentDataService) {}

  ngOnInit() {
    this.commentDataService
      .getLastCommentsByUser(this.userId)
      .pipe(monitor(this.streamMonitor))
      .subscribe(c => (this.comments = c));
  }
}
