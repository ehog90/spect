import { Component, Input, OnInit } from '@angular/core';
import { dereferLink, getDiscussionUrl } from '@helpers/string.helper';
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
   @Input()
   public thread: IThread;
   public watchedForum: IWatchedForum | null;
   private commentsFromLive = 0;
   public upvote = false;
   private upvoteTimer: NodeJS.Timeout;
   public downvote = false;
   private downvoteTimer: NodeJS.Timeout;
   public comment = false;
   private commentTimer: NodeJS.Timeout;

   public get commentCount() {
      return this.thread.commentCount + this.commentsFromLive;
   }

   constructor(
      public readonly glyphService: GlyphService,
      public readonly essentialDataService: EssentialDataService,
      public readonly liveDataService: LiveDataService
   ) {
      super();
   }

   public get dereferedPageLink() {
      return dereferLink(this.thread.link);
   }

   public get discussionUrl(): string {
      return this.thread != null && this.watchedForum != null
         ? getDiscussionUrl(this.watchedForum.disqusID, this.thread.slug)
         : '';
   }

   public ngOnInit(): void {
      this.essentialDataService.getForumInfo(this.thread.forumId).subscribe((x) => {
         this.watchedForum = x;
      });

      this.liveDataService.liveTickEvents
         .pipe(
            this.addAsDisposable(),
            filter((l) => l.threadId === this.thread.threadId)
         )
         .subscribe((l) => {
            if ('COMMENT' === l.eventType) {
               this.commentsFromLive += 1;
               clearTimeout(this.upvoteTimer);
               this.comment = true;
               this.commentTimer = setTimeout(() => (this.comment = false), 300);
            } else if ('VOTE' == l.eventType) {
               if (l.voteDirection == 1) {
                  clearTimeout(this.upvoteTimer);
                  this.upvote = true;
                  this.upvoteTimer = setTimeout(() => (this.upvote = false), 300);
               } else if (l.voteDirection == -1) {
                  clearTimeout(this.downvoteTimer);
                  this.downvote = true;
                  this.downvoteTimer = setTimeout(() => (this.downvote = false), 300);
               }
            }
         });
   }
}
