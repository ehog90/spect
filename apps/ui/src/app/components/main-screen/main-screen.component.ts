import { Component, OnInit, inject, signal } from '@angular/core';
import { EssentialDataService } from '@services/data/essential-data.service';
import { Observable, Subject, combineLatest } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { startOfDay, subHours } from 'date-fns';

import { ActivityRange } from '@app/types/chart.type';
import { Comment } from '@app/types/comment.type';
import { Thread } from '@app/types/thread.type';
import { CommentDataService } from './../../services/data/comment-data.service';
import { ThreadDataService } from './../../services/data/thread-data.service';
import { LiveDataService } from '@services/live-data.service';
import { appendUniqueComment, prependUniqueComment } from '@helpers/comment.helper';
import { Store } from '@ngxs/store';
import { MainScreenState } from '@app/store/main-screen/main-screen.state';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import {
   SetHoursBackward,
   SetMaxResults,
   SetSearch,
   SetTodayOnly,
} from '@app/store/main-screen/main-screen.actions';
import { ViewportScroller } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { InputThrottleDirective } from '../../directives/input-throttle.directive';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';
import { ThreadResultComponent } from '../thread/thread-result/thread-result.component';
import { RouterLink } from '@angular/router';
import { CommentComponent } from '../comment/comment.component';
import { UiButtonComponent } from '../ui/button/ui-button.component';
import { ActivityScaleService } from '../thread/thread-activity-histogram/activity-scale.service';

@UntilDestroy()
@Component({
   selector: 'regor-main-screen',
   templateUrl: './main-screen.component.html',
   styleUrls: ['./main-screen.component.scss'],
   providers: [ActivityScaleService],
   imports: [
      FaIconComponent,
      InputThrottleDirective,
      RangeSelectorComponent,
      LoadingDecoratorComponent,
      ThreadResultComponent,
      RouterLink,
      CommentComponent,
      UiButtonComponent,
   ],
})
export class MainScreenComponent implements OnInit {
   private readonly commentsDataService = inject(CommentDataService);
   private readonly threadDataService = inject(ThreadDataService);
   private readonly essentialDataService = inject(EssentialDataService);
   private readonly liveDataService = inject(LiveDataService);
   private readonly store = inject(Store);

   // #region Properties (14)

   private viewportScroller = inject(ViewportScroller);
   private search$ = this.store.select(MainScreenState.getSearch);

   /** Time axis shared by every thread card's histogram; mirrors the window the list was queried with. */
   public activityRange = signal<ActivityRange | null>(null);
   public hoursBackward = this.store.selectSignal(MainScreenState.getHousBackward);
   public hoursBackward$ = this.store.select(MainScreenState.getHousBackward);
   public lastRegorings = signal<Comment[]>([]);
   public lastThreads = signal<Thread[]>([]);
   public maxResults = this.store.selectSignal(MainScreenState.getMaxResults);
   public maxResults$ = this.store.select(MainScreenState.getMaxResults);
   public regorTokens = signal<string[]>([]);
   public regoringsMonitor = createMonitorSignal();
   public targetElement: Element;
   public threadsMonitor = createMonitorSignal();
   public todayOnly = this.store.selectSignal(MainScreenState.getTodayOnly);
   public todayOnly$ = this.store.select(MainScreenState.getTodayOnly);

   public search = this.store.selectSignal(MainScreenState.getSearch);

   // #endregion Properties (14)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (10)

   public getThreadsDataSource(
      enabledForToday: boolean,
      maxResults: number,
      hoursBackward: number,
      search: string | null = null,
   ): Observable<Thread[]> {
      return enabledForToday
         ? this.threadDataService.getThreadsForToday(maxResults, search)
         : this.threadDataService.getLastThreads(hoursBackward, maxResults, search);
   }

   public getThreadsQuery(
      enabledForToday: boolean,
      maxResults: number,
      hoursBackward: number,
      search: string | null = null,
   ) {
      return this.getThreadsDataSource(enabledForToday, maxResults, hoursBackward, search).pipe(
         tap(() => this.activityRange.set(this.buildActivityRange(enabledForToday, hoursBackward))),
         monitorSignal(this.threadsMonitor),
      );
   }

   public goToMentions() {
      this.viewportScroller.scrollToAnchor('mentions');
   }

   public loadComments() {
      this.lastRegorings.set([]);
      this.commentsDataService
         .getLastRegoringsStream('all', 50)
         .pipe(monitorSignal(this.regoringsMonitor))
         .subscribe((regoring) =>
            this.lastRegorings.update((regorings) => appendUniqueComment(regorings, regoring)),
         );
   }

   public loadThreads(enabledForToday: boolean, maxResults: number, hoursBackward: number) {
      this.getThreadsQuery(enabledForToday, maxResults, hoursBackward).subscribe((threads) =>
         this.lastThreads.set(threads),
      );
   }

   public ngOnInit(): void {
      this.targetElement = document.querySelector('html');
      this.essentialDataService
         .getRegorTokens()
         .subscribe((tokens) => this.regorTokens.set(tokens.map((t) => t.token)));

      this.loadComments();

      // The regorings room is owned by the header's live-icon-flow; we only subscribe here.
      this.liveDataService.regoringEvents
         .pipe(untilDestroyed(this))
         .subscribe((regoring) => this.addLiveRegoring(regoring));

      combineLatest([this.hoursBackward$, this.maxResults$, this.todayOnly$, this.search$])
         .pipe(
            untilDestroyed(this),
            switchMap(([hoursBackward, maxResults, todayOnly, search]) =>
               this.getThreadsQuery(todayOnly, maxResults, hoursBackward, search),
            ),
         )
         .subscribe((threads) => {
            this.lastThreads.set(threads);
         });
   }

   public refresh(event: Subject<unknown>) {
      const hoursBackward = this.store.selectSnapshot(MainScreenState.getHousBackward);
      const enabledForToday = this.store.selectSnapshot(MainScreenState.getTodayOnly);
      const maxResults = this.store.selectSnapshot(MainScreenState.getMaxResults);

      this.loadComments();
      this.loadThreads(enabledForToday, maxResults, hoursBackward);
      event.next({});
   }

   public setHoursBack(hours: number) {
      this.store.dispatch(new SetHoursBackward(hours));
   }

   public setMaxResults(maxResults: number) {
      this.store.dispatch(new SetMaxResults(maxResults));
   }

   public toggleTodayThreads() {
      const todayOnly = this.store.selectSnapshot(MainScreenState.getTodayOnly);
      this.store.dispatch(new SetTodayOnly(!todayOnly));
   }

   public onFilterValueChanged(value: string) {
      this.store.dispatch(new SetSearch(value));
   }

   public onClearSearch() {
      this.store.dispatch(new SetSearch(''));
   }

   // #endregion Public Methods (10)

   // #region Private Methods (2)

   private addLiveRegoring(regoring: Comment) {
      this.lastRegorings.update((regorings) => prependUniqueComment(regorings, regoring, 50));
   }

   /** Same window the backend used for the list: start of today, or `hoursBackward` hours back, up to now. */
   private buildActivityRange(enabledForToday: boolean, hoursBackward: number): ActivityRange {
      const end = new Date();
      return { start: enabledForToday ? startOfDay(end) : subHours(end, hoursBackward), end };
   }

   // #endregion Private Methods (2)
}
