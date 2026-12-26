import { Component, OnInit, OnDestroy, computed, input, signal, inject } from '@angular/core';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ACTIONS_MENU_POSITIONS } from '@helpers/menu.helper';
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
import { Router, RouterLink } from '@angular/router';
import { FormatToNowPipe } from '../../../pipes/format-to-now.pipe';
import { ThreadActivityHistogramComponent } from '../thread-activity-histogram/thread-activity-histogram.component';
import { ThreadTickFlowComponent } from '../thread-tick-flow/thread-tick-flow.component';
import { SwipeableDirective } from '@app/directives/swipeable.directive';
import { SwipeOverlayComponent } from '../../common/swipe-overlay/swipe-overlay.component';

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
         [regorSwipeable]="{
            leftLabel: 'Disqus',
            rightLabel: 'Cikk',
            onSwipeLeft: openDisqus.bind(this),
            onSwipeRight: openArticle.bind(this)
         }"
         (swipeProgress)="onSwipeProgress($event)"
      >
         <!-- Swipe Indicators -->
         <regor-swipe-overlay
            [progress]="swipeProgress()"
            [direction]="swipeDirection()"
            leftLabel="Disqus"
            rightLabel="Cikk"
            [accentColor]="watchedForum()?.visualData?.foregroundColor"
         >
            <fa-icon [icon]="['fas', 'newspaper']" swipe-right-icon />
            <regor-svg-glyph swipe-left-icon><regor-disqus-icon /></regor-svg-glyph>
         </regor-swipe-overlay>
         <header class="thread-head">
            <regor-forum-glyph [forumId]="thread().forumId" class="thread-glyph" />
            <div class="thread-heading">
               <a
                  class="thread-title"
                  [routerLink]="['/thread', thread().threadId]"
                  [state]="{ thread: thread() }"
                  (click)="$event.stopPropagation()"
               >
                  {{ thread().cleanTitle }}
               </a>
               @if (thread().message) {
                  <div class="thread-body">{{ thread().message }}</div>
               }
            </div>
            <div class="thread-date">
               @if (isLive()) {
                  <span class="thread-live" title="Élő közvetítés" aria-label="Élő közvetítés">
                     <span class="thread-live-dot"></span>
                     <span>Élő</span>
                  </span>
               }
               <span class="thread-date-rel">{{ thread().created | formatToNow }}</span>
               <span class="thread-date-abs">{{ thread().created | date: 'yyyy.MM.dd. HH:mm' }}</span>
            </div>
         </header>

         <regor-thread-activity-histogram
            [threadId]="thread().threadId"
            [range]="activityRange()"
            [created]="thread().created"
            [visualData]="watchedForum()?.visualData"
            [streamingWindows]="thread().streamingTimeWindows"
            [live]="isLive()"
         />

         <footer class="thread-toolbar">
            <a
               class="thread-pill"
               [routerLink]="['/thread', thread().threadId]"
               [state]="{ thread: thread() }"
               (click)="$event.stopPropagation()"
            >
               <fa-icon [icon]="['fas', 'chart-column']" />
               <span>Részletek</span>
            </a>
            <button
               type="button"
               class="thread-pill thread-pill--menu"
               [cdkMenuTriggerFor]="actionsMenu"
               [cdkMenuPosition]="menuPositions"
               (click)="$event.stopPropagation()"
               [attr.aria-label]="'Műveletek, ' + commentCount() + ' komment'"
            >
               <fa-icon [icon]="['fas', 'comment']" />{{ commentCount() }}
               <fa-icon class="trigger-icon" [icon]="['fas', 'ellipsis']" />
            </button>
            <ng-template #actionsMenu>
               <div
                  class="actions-menu"
                  cdkMenu
                  [style.--menu-bg]="watchedForum()?.visualData?.backgroundColor ?? '#1c1f27'"
                  [style.--menu-fg]="watchedForum()?.visualData?.foregroundColor ?? '#ffffff'"
               >
                  <button class="menu-item" type="button" cdkMenuItem (cdkMenuItemTriggered)="openChronology()">
                     <fa-icon class="menu-icon" icon="comments" />
                     <span class="menu-label">Szál kronológiája</span>
                  </button>
                  <button class="menu-item" type="button" cdkMenuItem (cdkMenuItemTriggered)="openDisqus()">
                     <regor-svg-glyph class="menu-icon"><regor-disqus-icon /></regor-svg-glyph>
                     <span class="menu-label">Megnyitás Disqus-on</span>
                  </button>
                  <button class="menu-item" type="button" cdkMenuItem (cdkMenuItemTriggered)="openArticle()">
                     <fa-icon class="menu-icon" icon="globe" />
                     <span class="menu-label">Eredeti oldal</span>
                  </button>
                  <div class="menu-separator" role="separator"></div>
                  <button class="menu-item" type="button" cdkMenuItem (cdkMenuItemTriggered)="downloadText()">
                     <fa-icon class="menu-icon" [icon]="['fas', 'file-alt']" />
                     <span class="menu-label">Letöltés TXT</span>
                  </button>
               </div>
            </ng-template>
            <regor-thread-tick-flow [threadId]="thread().threadId" />
         </footer>
      </article>
   `,
   styleUrls: ['./thread-result.component.scss'],
   imports: [
      CdkMenu,
      CdkMenuItem,
      CdkMenuTrigger,
      ForumColoringDirective,
      ForumGlyphComponent,
      FaIconComponent,
      SvgGlyphComponent,
      DisqusIconComponent,
      DatePipe,
      FormatToNowPipe,
      RouterLink,
      ThreadActivityHistogramComponent,
      ThreadTickFlowComponent,
      SwipeableDirective,
      SwipeOverlayComponent,
   ],
})
export class ThreadResultComponent implements OnInit, OnDestroy {
   readonly essentialDataService = inject(EssentialDataService);
   readonly liveDataService = inject(LiveDataService);
   private readonly store = inject(Store);
   private readonly router = inject(Router);
   public readonly menuPositions = ACTIONS_MENU_POSITIONS;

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
   }

   public ngOnDestroy(): void {
      // Cleanup handled by SwipeableDirective
   }

   public onSwipeProgress(event: { progress: number; direction: 'left' | 'right' | null }): void {
      this.swipeProgress.set(event.progress);
      this.swipeDirection.set(event.direction);
   }

   public openDisqus(): void {
      window.open(this.discussionUrl(), '_blank');
   }

   public openArticle(): void {
      window.open(this.originalUrl(), '_blank');
   }

   public openChronology(): void {
      this.router.navigate(['/thread-view'], { queryParams: { threadId: this.thread().threadId } });
   }

   public downloadText(): void {
      const link = document.createElement('a');
      link.href = `/api/threads/chronology/${this.thread().threadId}/txt`;
      link.download = '';
      link.click();
   }

   // #endregion Public Methods (1)
}
