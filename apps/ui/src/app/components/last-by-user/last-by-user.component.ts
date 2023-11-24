import { Component, Input, OnInit } from '@angular/core';
import { IComment } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { CommentDataService } from '@services/data/comment-data.service';
import { LocalStorage } from 'ngx-webstorage';
import { Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';

@UntilDestroy()
@Component({
   selector: 'regor-last-by-user',
   templateUrl: './last-by-user.component.html',
   styleUrls: ['./last-by-user.component.scss'],
})
export class LastByUserComponent implements OnInit {
   // #region Properties (3)

   public comments: IComment[] = [];
   public streamMonitor = createMonitor();
   @Input()
   public userId: string;
   @LocalStorage()
   public limit!: number;

   private querySubscription: Subscription;

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(private commentDataService: CommentDataService) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {
      if (!this.limit) {
         this.limit = 100;
      }
   }

   public loadComments() {
      this.comments = [];
      this.querySubscription?.unsubscribe();
      this.querySubscription = this.commentDataService
         .getLastCommentsByUserEventStream(this.userId, this.limit)
         .pipe(monitor(this.streamMonitor), untilDestroyed(this))
         .subscribe((c) => this.comments.push(c));
   }

   // #endregion Public Methods (1)
}
