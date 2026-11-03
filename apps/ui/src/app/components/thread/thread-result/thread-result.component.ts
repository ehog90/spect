import { Component, OnInit, computed, input, signal, inject } from '@angular/core';
import { dereferLink, getDiscussionUrl } from '@helpers/string.helper';
import { debounceTime, filter } from 'rxjs/operators';

import { IActivityRange, IThread, ITickEvent, IWatchedForum } from './../../../interfaces';
import { EssentialDataService } from './../../../services/data/essential-data.service';
import { LiveDataService } from './../../../services/live-data.service';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { Store } from '@ngxs/store';
import { Observable } from 'rxjs';
import { GenericState } from '../../../store/generic/generic.state';
import { ForumColoringDirective } from '../../../directives/forum-coloring.directive';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { SvgGlyphComponent } from '../../svg-glyph/svg-glyph.component';
import { DisqusIconComponent } from '../../icons/disqus-icon/disqus-icon.component';
import { DatePipe } from '@angular/common';
import { FormatToNowPipe } from '../../../pipes/format-to-now.pipe';
import { ThreadActivityHistogramComponent } from '../thread-activity-histogram/thread-activity-histogram.component';
@UntilDestroy()
@Component({
   selector: 'regor-thread-result',
   template: `
      <article
         class="thread-card"
         regorForumColoring
         [style.--thread-card-tint]="watchedForum()?.visualData?.backgroundColor"
         [fgColor]="watchedForum()?.visualData?.foregroundColor"
      >
         <header class="thread-head">
            <regor-forum-glyph [forumId]="thread().forumId" class="thread-glyph" />
            <div class="thread-heading">
               <div class="thread-title">{{ thread().cleanTitle }}</div>
               @if (thread().message) {
                  <div class="thread-body">{{ thread().message }}</div>
               }
            </div>
            <div class="thread-date">
               <span class="thread-date-rel">{{ thread().created | formatToNow }}</span>
               <span class="thread-date-abs">{{ thread().created | date: 'yyyy.MM.dd. HH:mm' }}</span>
            </div>
         </header>

         <regor-thread-activity-histogram
            [threadId]="thread().threadId"
            [range]="activityRange()"
            [created]="thread().created"
            [visualData]="watchedForum()?.visualData"
         />

         <footer class="thread-toolbar">
            <div
               class="thread-actions"
               regorForumColoring
               [fgColor]="watchedForum()?.visualData?.foregroundColor"
            >
               <a
                  class="thread-action"
                  regorForumColoring
                  [fgColor]="watchedForum()?.visualData?.foregroundColor"
                  [href]="originalUrl()"
                  (click)="$event.stopPropagation()"
                  target="_blank"
                  title="Eredeti oldal"
               >
                  <fa-icon icon="globe" />
                  <span>Eredeti</span>
               </a>
               <a
                  class="thread-action"
                  regorForumColoring
                  [fgColor]="watchedForum()?.visualData?.foregroundColor"
                  [href]="'/api/threads/chronology/' + thread().threadId + '/txt'"
                  (click)="$event.stopPropagation()"
                  download
                  title="Letöltés TXT"
               >
                  <fa-icon [icon]="['fas', 'file-alt']" />
                  <span>TXT</span>
               </a>
               <a
                  class="thread-action thread-comments"
                  regorForumColoring
                  [fgColor]="watchedForum()?.visualData?.foregroundColor"
                  [href]="discussionUrl()"
                  (click)="$event.stopPropagation()"
                  target="_blank"
               >
                  <regor-svg-glyph><regor-disqus-icon /></regor-svg-glyph>
                  <span>{{ commentCount() }}</span>
               </a>
            </div>
            <span class="thread-ticks">
               @if (isLive()) {
                  <span class="thread-live" title="Élő közvetítés" aria-label="Élő közvetítés">
                     <span class="thread-live-dot"></span>
                     <span>Élő</span>
                  </span>
               }
               @if (upvote()) {
                  <span class="thread-tick thread-tick-up">
                     <fa-icon icon="thumbs-up" />
                  </span>
               }
               @if (downvote()) {
                  <span class="thread-tick thread-tick-down">
                     <fa-icon icon="thumbs-down" />
                  </span>
               }
               @if (comment()) {
                  <span class="thread-tick thread-tick-comment">
                     <fa-icon icon="comment" />
                  </span>
               }
            </span>
         </footer>
      </article>
   `,
   styleUrls: ['./thread-result.component.scss'],
   imports: [
      ForumColoringDirective,
      ForumGlyphComponent,
      FaIconComponent,
      SvgGlyphComponent,
      DisqusIconComponent,
      DatePipe,
      FormatToNowPipe,
      ThreadActivityHistogramComponent,
   ],
})
export class ThreadResultComponent implements OnInit {
   readonly essentialDataService = inject(EssentialDataService);
   readonly liveDataService = inject(LiveDataService);
   private readonly store = inject(Store);

   // #region Properties (8)

   private commentsFromLive = signal(0);
   public comment = signal(false);
   public downvote = signal(false);
   public upvote = signal(false);
   public thread = input.required<IThread>();
   /** Shared histogram axis; `null` lets each card fit its own activity span. */
   public activityRange = input<IActivityRange | null>(null);
   public watchedForum = signal<IWatchedForum | null>(null);
   public newComments$ = new Observable<ITickEvent>();
   public newUpvotes$ = new Observable<ITickEvent>();
   public newDownvotes$ = new Observable<ITickEvent>();
   public newCommentsDebounced$ = new Observable<ITickEvent>();
   public newUpvotesDebounced$ = new Observable<ITickEvent>();
   public newDownvotesDebounced$ = new Observable<ITickEvent>();
   public disqusDereferer = this.store.selectSignal(GenericState.getDisqusDereferer);
   public externalDereferer = this.store.selectSignal(GenericState.getExternalDereferer);

   // #endregion Properties (8)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (4)

   public commentCount = computed(() => {
      return this.thread().commentCount + this.commentsFromLive();
   });

   public discussionUrl = computed(() => {
      const link =
         this.thread &&
         this.watchedForum &&
         getDiscussionUrl(this.watchedForum().disqusID, this.thread().slug);
      return this.externalDereferer() ? dereferLink(link) : link;
   });

   public isLive = computed(() => this.liveDataService.liveThreadIds().has(this.thread().threadId));

   public originalUrl = computed(() => {
      const link = this.thread().link;
      return this.externalDereferer() ? dereferLink(link) : link;
   });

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

      this.newCommentsDebounced$ = this.newComments$.pipe(debounceTime(300));
      this.newDownvotesDebounced$ = this.newDownvotes$.pipe(debounceTime(300));
      this.newUpvotesDebounced$ = this.newUpvotes$.pipe(debounceTime(300));

      this.newComments$.pipe(untilDestroyed(this)).subscribe((_) => {
         this.comment.set(true);
         this.commentsFromLive.update((v) => v + 1);
      });

      this.newUpvotes$.pipe(untilDestroyed(this)).subscribe((_) => {
         this.upvote.set(true);
      });

      this.newDownvotes$.pipe(untilDestroyed(this)).subscribe((_) => {
         this.downvote.set(true);
      });

      this.newCommentsDebounced$.pipe(untilDestroyed(this)).subscribe(() => this.comment.set(false));
      this.newUpvotesDebounced$.pipe(untilDestroyed(this)).subscribe(() => this.upvote.set(false));
      this.newDownvotesDebounced$.pipe(untilDestroyed(this)).subscribe(() => this.downvote.set(false));

      this.essentialDataService.getForumInfo(this.thread().forumId).subscribe((x) => {
         this.watchedForum.set(x);
      });
   }

   // #endregion Public Methods (1)
}
