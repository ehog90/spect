import { Component, OnInit, OnDestroy, computed, input, signal, inject } from '@angular/core';
import { Router } from '@angular/router';
import { dereferLink, getDiscussionUrl } from '@helpers/string.helper';
import { filter } from 'rxjs/operators';

import { ActivityRange } from '@app/types/chart.type';
import { WatchedForum } from '@app/types/forum.type';
import { TickEvent } from '@app/types/live.type';
import { Thread } from '@app/types/thread.type';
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
import { ThreadTickFlowComponent } from '../thread-tick-flow/thread-tick-flow.component';
import { CommentGestureService } from '../../comment/comment-gesture.service';
import { ElementRef } from '@angular/core';

@UntilDestroy()
@Component({
   selector: 'regor-thread-result',
   template: `
      <article
         class="thread-card"
         [class.swipe-active]="swipeProgress() > 0"
         [style.--swipe-progress]="swipeProgress()"
         regorForumColoring
         [style.--thread-card-tint]="watchedForum()?.visualData?.backgroundColor"
         [fgColor]="watchedForum()?.visualData?.foregroundColor"
      >
         <!-- Swipe Indicators -->
         @if (swipeProgress() > 0) {
            <div class="swipe-overlay" [class]="'swipe-' + swipeDirection()">
               <div class="swipe-indicator left">
                  <div class="swipe-icon">
                     <fa-icon [icon]="['fas', 'arrow-left']" />
                  </div>
                  <div class="swipe-label">Disqus</div>
               </div>
               <div class="swipe-indicator right">
                  <div class="swipe-icon">
                     <fa-icon [icon]="['fas', 'arrow-right']" />
                  </div>
                  <div class="swipe-label">Cikk</div>
               </div>
            </div>
         }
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
            </span>
            <regor-thread-tick-flow [threadId]="thread().threadId" />
         </footer>
      </article>
   `,
   styleUrls: ['./thread-result.component.scss'],
   providers: [CommentGestureService],
   imports: [
      ForumColoringDirective,
      ForumGlyphComponent,
      FaIconComponent,
      SvgGlyphComponent,
      DisqusIconComponent,
      DatePipe,
      FormatToNowPipe,
      ThreadActivityHistogramComponent,
      ThreadTickFlowComponent,
   ],
})
export class ThreadResultComponent implements OnInit, OnDestroy {
   readonly essentialDataService = inject(EssentialDataService);
   readonly liveDataService = inject(LiveDataService);
   private readonly store = inject(Store);
   private readonly gestureService = inject(CommentGestureService);
   private readonly elementRef = inject(ElementRef);

   // #region Properties (8)

   private commentsFromLive = signal(0);
   public thread = input.required<Thread>();
   /** Shared histogram axis; `null` lets each card fit its own activity span. */
   public activityRange = input<ActivityRange | null>(null);
   public watchedForum = signal<WatchedForum | null>(null);
   public newComments$ = new Observable<TickEvent>();
   public disqusDereferer = this.store.selectSignal(GenericState.getDisqusDereferer);
   public externalDereferer = this.store.selectSignal(GenericState.getExternalDereferer);
   public swipeProgress = signal(0);
   public swipeDirection = signal<'left' | 'right' | null>(null);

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

      this.newComments$.pipe(untilDestroyed(this)).subscribe(() => {
         this.commentsFromLive.update((v) => v + 1);
      });

      this.essentialDataService.getForumInfo(this.thread().forumId).subscribe((x) => {
         this.watchedForum.set(x);
      });

      // Setup gesture detection
      const cardElement = this.elementRef.nativeElement.querySelector('.thread-card');
      if (cardElement) {
         this.gestureService.attachToElement(cardElement);

         this.gestureService
            .getSwipeEvents()
            .pipe(untilDestroyed(this))
            .subscribe((event) => {
               if (event.direction === 'left') {
                  window.open(this.discussionUrl(), '_blank');
               } else if (event.direction === 'right') {
                  window.open(this.originalUrl(), '_blank');
               }
               this.resetSwipeState();
            });

         this.gestureService
            .getSwipeProgress()
            .pipe(untilDestroyed(this))
            .subscribe((event) => {
               this.swipeProgress.set(event.progress);
               this.swipeDirection.set(event.direction);
            });
      }
   }

   public ngOnDestroy(): void {
      this.gestureService.destroy();
   }

   private resetSwipeState(): void {
      setTimeout(() => {
         this.swipeProgress.set(0);
         this.swipeDirection.set(null);
      }, 300);
   }

   // #endregion Public Methods (1)
}
