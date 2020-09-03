import { Component, OnInit } from '@angular/core';
import { IComment } from '@app/interfaces';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { CommentDataService } from '@services/data/comment-data.service';
import { LocalStorage } from 'ngx-webstorage';
import { Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

import { WithDispose } from './../../mixins/with-dispose';

@Component({
   selector: 'regor-top-comments',
   templateUrl: './top-comments.component.html',
   styleUrls: ['./top-comments.component.scss'],
})
export class TopCommentsComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (3)
   public dirtyHours!: number;
   @LocalStorage()
   public hours!: number;
   public limit = 100;
   public streamMonitor = createMonitor();
   public comments: IComment[] = [];
   public hoursChanged = new Subject<number>();

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(private commentDataService: CommentDataService) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {
      if (!this.hours) {
         this.hours = this.dirtyHours = 24;
      } else {
         this.dirtyHours = this.hours;
      }
      this.hoursChanged.pipe(debounceTime(500), this.addAsDisposable()).subscribe((hours) => {
         this.hours = this.dirtyHours = hours;
         this.loadTopComments();
      });
      this.hoursChanged.pipe(this.addAsDisposable()).subscribe((hours) => {
         this.dirtyHours = hours;
      });
      this.loadTopComments();
   }

   public loadTopComments() {
      this.commentDataService
         .getMostUpvotedComments(this.hours, this.limit)
         .pipe(monitor(this.streamMonitor))
         .subscribe((comments) => (this.comments = comments));
   }

   // #endregion Public Methods (1)
}
