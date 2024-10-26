import { Component, Input, OnInit, inject } from '@angular/core';
import { BackendService } from '@services/backend.service';
import { CommentDataService } from '@services/data/comment-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { forkJoin } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';

import { IComment, IUser, IVote } from './../../interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { CommentComponent } from '../comment/comment.component';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';

@Component({
   selector: 'regor-vote-view',
   template: `
      <div class="mb-1">
         @if (streamMonitor.isActive) {
            <div class="loader text-center text-primary">
               <fa-icon [icon]="['fas', 'spinner']" animation="spin"></fa-icon>
            </div>
         } @else {
            <div
               class="mb-1"
               [class.text-danger]="vote?.vote === -1"
               [class.text-success]="vote?.vote === 1"
               [class.text-white]="vote?.vote === 0"
            >
               <h5>
                  <span class="me-1">
                     @if (vote?.vote === 1) {
                        <fa-icon [icon]="['fas', 'chevron-circle-up']"></fa-icon>
                     }
                     @if (vote?.vote === 0) {
                        <fa-icon [icon]="['fas', 'chevron-circle-left']"></fa-icon>
                     }
                     @if (vote?.vote === -1) {
                        <fa-icon [icon]="['fas', 'chevron-circle-down']"></fa-icon>
                     }
                  </span>
                  {{ userData?.lastKnownNames?.displayName }}
               </h5>
            </div>
            @if (comment) {
               <regor-comment [comment]="comment"></regor-comment>
            }
            @if (!comment) {
               <div class="alert alert-danger">
                  <h5><regor-forum-glyph [forumId]="vote?.forumId"></regor-forum-glyph></h5>
                  A komment nincs mentve.
               </div>
            }
         }
      </div>
   `,
   styleUrls: ['./vote-view.component.scss'],
   standalone: true,
   imports: [FaIconComponent, CommentComponent, ForumGlyphComponent],
})
export class VoteViewComponent implements OnInit {
   backendService = inject(BackendService);
   private commentDataService = inject(CommentDataService);
   userDataService = inject(UserDataService);

   // #region Properties (4)

   public comment: IComment;
   public streamMonitor = createMonitor();
   public userData: IUser;
   @Input()
   public vote: IVote;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor() {}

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
