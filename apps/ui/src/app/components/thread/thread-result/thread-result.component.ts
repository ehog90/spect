import { Component, Input, OnInit, computed } from '@angular/core';
import { dereferLink, getDiscussionUrl } from '@helpers/string.helper';
import moment from 'moment';
import { filter } from 'rxjs/operators';

import { IThread, IWatchedForum } from './../../../interfaces';
import { EssentialDataService } from './../../../services/data/essential-data.service';
import { LiveDataService } from './../../../services/live-data.service';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { toSignal } from '@angular/core/rxjs-interop';
import { Select } from '@ngxs/store';
import { Observable } from 'rxjs';
import { GenericState } from '../../../store/generic/generic.state';

@UntilDestroy()
@Component({
   selector: 'regor-thread-result',
   templateUrl: './thread-result.component.html',
   styleUrls: ['./thread-result.component.scss'],
})
export class ThreadResultComponent implements OnInit {
   // #region Properties (8)

   private commentsFromLive = 0;
   private downvoteTimer: any;
   private upvoteTimer: any;

   public comment = false;
   public downvote = false;
   @Input()
   public thread: IThread;
   public upvote = false;
   public watchedForum: IWatchedForum | null;

   @Select(GenericState.getDisqusDereferer)
   private disqusDereferer$!: Observable<boolean>;

   @Select(GenericState.getExternalDereferer)
   private externalDereferer$!: Observable<boolean>;

   public disqusDereferer = toSignal(this.disqusDereferer$);
   public externalDereferer = toSignal(this.externalDereferer$);

   // #endregion Properties (8)

   // #region Constructors (1)

   constructor(
      public readonly essentialDataService: EssentialDataService,
      public readonly liveDataService: LiveDataService,
   ) {}

   // #endregion Constructors (1)

   // #region Public Accessors (4)

   public get commentCount() {
      return this.thread.commentCount + this.commentsFromLive;
   }

   public discussionUrl = computed(() => {
      const link =
         this.thread && this.watchedForum && getDiscussionUrl(this.watchedForum.disqusID, this.thread.slug);
      return this.externalDereferer() ? dereferLink(link) : link;
   });

   public originalUrl = computed(() => {
      const link = this.thread.link;
      return this.externalDereferer() ? dereferLink(link) : link;
   });

   public get timeAgo() {
      return moment(this.thread.created).fromNow();
   }

   // #endregion Public Accessors (4)

   // #region Public Methods (1)

   public ngOnInit(): void {
      this.essentialDataService.getForumInfo(this.thread.forumId).subscribe((x) => {
         this.watchedForum = x;
      });

      this.liveDataService.tickEvents
         .pipe(
            untilDestroyed(this),
            filter((l) => l.threadId === this.thread.threadId),
         )
         .subscribe((l) => {
            if ('COMMENT' === l.eventType) {
               this.commentsFromLive += 1;
               clearTimeout(this.upvoteTimer);
               this.comment = true;
               setTimeout(() => (this.comment = false), 300);
            } else if ('VOTE' === l.eventType) {
               if (l.voteDirection === 1) {
                  clearTimeout(this.upvoteTimer);
                  this.upvote = true;
                  this.upvoteTimer = setTimeout(() => (this.upvote = false), 300);
               } else if (l.voteDirection === -1) {
                  clearTimeout(this.downvoteTimer);
                  this.downvote = true;
                  this.downvoteTimer = setTimeout(() => (this.downvote = false), 300);
               }
            }
         });
   }

   // #endregion Public Methods (1)
}
