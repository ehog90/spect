import { Component, OnInit, computed, input, signal, inject } from '@angular/core';
import { dereferLink, getDiscussionUrl } from '@helpers/string.helper';
import { debounceTime, filter } from 'rxjs/operators';

import { IThread, ITickEvent, IWatchedForum } from './../../../interfaces';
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
@UntilDestroy()
@Component({
   selector: 'regor-thread-result',
   template: `
      <div
         class="card thread-container d-flex align-items-stretch mb-1 mb-md-2 p-2"
         regorForumColoring
         [bgColor]="watchedForum()?.visualData?.backgroundColor"
         regorForumColoring
         [fgColor]="watchedForum()?.visualData?.foregroundColor"
      >
         <div class="d-flex flex-column justify-content-between">
            <div class="mb-1">
               <div class="thread-header">
                  <regor-forum-glyph [forumId]="thread().forumId" class="me-1" />
                  {{ thread().cleanTitle }}
               </div>
               @if (thread().message) {
                  <div class="thread-body mt-1 mb-1">{{ thread().message }}</div>
               }
            </div>
            <div class="thread-toolbar">
               <a
                  class="me-2 font-weight-bold"
                  regorForumColoring
                  [fgColor]="watchedForum()?.visualData?.foregroundColor"
                  [href]="originalUrl()"
                  (click)="$event.stopPropagation()"
                  target="_blank"
               >
                  <fa-icon icon="globe" />
               </a>
               <a
                  class="me-1 font-weight-bold"
                  regorForumColoring
                  [fgColor]="watchedForum()?.visualData?.foregroundColor"
                  [href]="'/api/threads/chronology/' + thread().threadId + '/txt'"
                  (click)="$event.stopPropagation()"
                  download
                  title="Letöltés TXT"
               >
                  <fa-icon [icon]="['fas', 'file-alt']" />
               </a>
               <a
                  class="me-1 font-weight-bold"
                  regorForumColoring
                  [fgColor]="watchedForum()?.visualData?.foregroundColor"
                  [href]="discussionUrl()"
                  (click)="$event.stopPropagation()"
                  target="_blank"
               >
                  <regor-svg-glyph><regor-disqus-icon /></regor-svg-glyph>
                  {{ commentCount() }}
               </a>
               <span>
                  <fa-icon icon="calendar" class="me-1" />
                  {{ thread().created | formatToNow }} | {{ thread().created | date: 'yyyy.MM.dd. HH:mm' }}
               </span>
               @if (upvote()) {
                  <span class="me-1">
                     <fa-icon icon="thumbs-up" />
                  </span>
               }
               @if (downvote()) {
                  <span class="me-1">
                     <fa-icon icon="thumbs-down" />
                  </span>
               }
               @if (comment()) {
                  <span class="me-1">
                     <fa-icon icon="comment" />
                  </span>
               }
            </div>
         </div>
      </div>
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
   public watchedForum = signal<IWatchedForum | null>(null);
   public newComments$ = new Observable<ITickEvent>();
   public newUpvotes$ = new Observable<ITickEvent>();
   public newDownvotes$ = new Observable<ITickEvent>();
   public newCommentsDebounced$ = new Observable<ITickEvent>();
   public newUpvotesDebounced$ = new Observable<ITickEvent>();
   public newDownvotesDebounced$ = new Observable<ITickEvent>();
   public disqusDereferer = this.store.selectSignal(GenericState.getDisqusDereferer);
   public externalDereferer = this.store.selectSignal(GenericState.getExternalDereferer);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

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
