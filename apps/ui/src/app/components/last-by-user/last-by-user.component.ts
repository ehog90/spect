import { Component, Input, OnInit } from '@angular/core';
import { IComment } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { CommentDataService } from '@services/data/comment-data.service';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-last-by-user',
   templateUrl: './last-by-user.component.html',
   styleUrls: ['./last-by-user.component.scss'],
})
export class LastByUserComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (3)

   public comments: IComment[] = [];
   public streamMonitor = createMonitor();
   @Input()
   public userId: string;

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(private commentDataService: CommentDataService) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {
      this.comments = [];
      this.commentDataService
         .getLastCommentsByUserEventStream(this.userId)
         .pipe(monitor(this.streamMonitor), this.addAsDisposable())
         .subscribe((c) => this.comments.push(c));
   }

   // #endregion Public Methods (1)
}
