import { Component, Input } from '@angular/core';
import { IComment } from '@app/interfaces';
import { SetMaxComments } from '@app/store/comment/comment.actions';
import { CommentState } from '@app/store/comment/comment.state';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { Store } from '@ngxs/store';
import { CommentDataService } from '@services/data/comment-data.service';
import { Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';

@UntilDestroy()
@Component({
   selector: 'regor-last-by-user',
   templateUrl: './last-by-user.component.html',
   styleUrls: ['./last-by-user.component.scss'],
})
export class LastByUserComponent {
   // #region Properties (3)

   public comments: IComment[] = [];
   public streamMonitor = createMonitor();
   @Input()
   public userId: string;

   public maxComments = this.store.selectSignal(CommentState.getMaxComments);

   private querySubscription: Subscription;

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(
      private readonly commentDataService: CommentDataService,
      private readonly store: Store,
   ) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public loadComments() {
      this.comments = [];
      this.querySubscription?.unsubscribe();
      this.querySubscription = this.commentDataService
         .getLastCommentsByUserEventStream(this.userId, this.maxComments())
         .pipe(monitor(this.streamMonitor), untilDestroyed(this))
         .subscribe((c) => this.comments.push(c));
   }

   public setMaxComments(value: number) {
      this.store.dispatch(new SetMaxComments(value));
   }

   // #endregion Public Methods (1)
}
