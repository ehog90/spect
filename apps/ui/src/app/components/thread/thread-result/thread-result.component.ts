import { Component, Input, OnInit } from '@angular/core';
import { dereferLink, getDiscussionUrl } from '@helpers/string.helper';
import * as moment from 'moment';
import { filter } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

import { IThread, IWatchedForum } from './../../../interfaces';
import { WithDispose } from './../../../mixins/with-dispose';
import { EssentialDataService } from './../../../services/data/essential-data.service';
import { GlyphService } from './../../../services/glyph.service';
import { LiveDataService } from './../../../services/live-data.service';

@Component({
   selector: 'regor-thread-result',
   templateUrl: './thread-result.component.html',
   styleUrls: ['./thread-result.component.scss'],
})
export class ThreadResultComponent extends Mixin(WithDispose) implements OnInit {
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

   // #endregion Properties (8)

   // #region Constructors (1)

   constructor(
      public readonly glyphService: GlyphService,
      public readonly essentialDataService: EssentialDataService,
      public readonly liveDataService: LiveDataService
   ) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Accessors (4)

   public get commentCount() {
      return this.thread.commentCount + this.commentsFromLive;
   }

   public get dereferedPageLink() {
      return dereferLink(this.thread.link);
   }

   public get discussionUrl(): string {
      return this.thread != null && this.watchedForum != null
         ? getDiscussionUrl(this.watchedForum.disqusID, this.thread.slug)
         : '';
   }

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
            this.addAsDisposable(),
            filter((l) => l.threadId === this.thread.threadId)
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
