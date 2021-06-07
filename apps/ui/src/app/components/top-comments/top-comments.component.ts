import { Component, OnInit } from '@angular/core';
import { IComment } from '@app/interfaces';
import { CommentDataService } from '@services/data/comment-data.service';
import { LocalStorage } from 'ngx-webstorage';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { Mixin } from 'ts-mixer';

import { WithDispose } from './../../mixins/with-dispose';

@Component({
   selector: 'regor-top-comments',
   templateUrl: './top-comments.component.html',
   styleUrls: ['./top-comments.component.scss'],
})
export class TopCommentsComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (3)
   @LocalStorage()
   public hours!: number;
   public limit = 100;
   public streamMonitor = createMonitor();
   public comments: IComment[] = [];

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(private commentDataService: CommentDataService) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {
      if (!this.hours) {
         this.hours = 24;
      }
   }

   public loadTopComments() {
      this.commentDataService
         .getMostUpvotedComments(this.hours, this.limit)
         .pipe(monitor(this.streamMonitor))
         .subscribe((comments) => (this.comments = comments));
   }

   // #endregion Public Methods (1)
}
