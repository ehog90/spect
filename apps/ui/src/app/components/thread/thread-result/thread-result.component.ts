import { Component, OnInit, computed, input, signal } from '@angular/core';
import { dereferLink, getDiscussionUrl } from '@helpers/string.helper';
import moment from 'moment';
import { filter } from 'rxjs/operators';

import { IThread, ITickEvent, IWatchedForum } from './../../../interfaces';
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

   private commentsFromLive = signal(0);
   private commentTimer: any;
   private downvoteTimer: any;
   private upvoteTimer: any;

   public comment = signal(false);
   public downvote = signal(false);
   public upvote = signal(false);
   public thread = input.required<IThread>();
   public watchedForum: IWatchedForum | null;
   public newComments$ = new Observable<ITickEvent>();
   public newUpvotes$ = new Observable<ITickEvent>();
   public newDownvotes$ = new Observable<ITickEvent>();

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

   public commentCount = computed(() => {
      return this.thread().commentCount + this.commentsFromLive();
   });

   public discussionUrl = computed(() => {
      const link =
         this.thread && this.watchedForum && getDiscussionUrl(this.watchedForum.disqusID, this.thread().slug);
      return this.externalDereferer() ? dereferLink(link) : link;
   });

   public originalUrl = computed(() => {
      const link = this.thread().link;
      return this.externalDereferer() ? dereferLink(link) : link;
   });

   public get timeAgo() {
      return moment(this.thread().created).fromNow();
   }

   // #endregion Public Accessors (4)

   // #region Public Methods (1)

   public ngOnInit(): void {
      this.newComments$ = this.liveDataService.tickEvents.pipe(
         filter((l) => l.threadId === this.thread().threadId && l.eventType == 'COMMENT'),
      );

      this.newUpvotes$ = this.liveDataService.tickEvents.pipe(
         filter(
            (l) => l.threadId === this.thread().threadId && l.eventType == 'VOTE' && l.voteDirection === 1,
         ),
      );
      this.newDownvotes$ = this.liveDataService.tickEvents.pipe(
         filter(
            (l) => l.threadId === this.thread().threadId && l.eventType == 'VOTE' && l.voteDirection === -1,
         ),
      );

      this.newComments$.pipe(untilDestroyed(this)).subscribe((_) => {
         this.comment.set(true);
         this.commentsFromLive.update((v) => v + 1);
         clearTimeout(this.commentTimer);
         this.commentTimer = setTimeout(() => this.comment.set(false), 300);
      });

      this.newUpvotes$.pipe(untilDestroyed(this)).subscribe((_) => {
         this.upvote.set(true);
         clearTimeout(this.upvoteTimer);
         this.upvoteTimer = setTimeout(() => this.upvote.set(false), 300);
      });

      this.newDownvotes$.pipe(untilDestroyed(this)).subscribe((_) => {
         this.downvote.set(true);
         clearTimeout(this.downvoteTimer);
         this.downvoteTimer = setTimeout(() => this.downvote.set(false), 300);
      });

      this.essentialDataService.getForumInfo(this.thread().forumId).subscribe((x) => {
         this.watchedForum = x;
      });
   }

   // #endregion Public Methods (1)
}
