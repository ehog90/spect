import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { EssentialDataService } from '@services/data/essential-data.service';
import { BehaviorSubject, EMPTY, Observable, Subject, combineLatest } from 'rxjs';
import {
   catchError,
   distinctUntilChanged,
   map,
   scan,
   startWith,
   switchMap,
   takeUntil,
   tap,
} from 'rxjs/operators';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { startOfDay, subHours } from 'date-fns';

import { ActivityRange } from '@app/types/chart.type';
import { Comment } from '@app/types/comment.type';
import { Thread, ThreadListQuery } from '@app/types/thread.type';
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
import { ThreadResultComponent } from '../thread/thread-result/thread-result.component';
import { RouterLink } from '@angular/router';
import { CommentComponent } from '../comment/comment.component';
import { UiButtonComponent } from '../ui/button/ui-button.component';
import { UiSegmentedComponent, UiSegmentedOption } from '../ui/segmented/ui-segmented.component';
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
      ThreadResultComponent,
      RouterLink,
      CommentComponent,
      UiButtonComponent,
      UiSegmentedComponent,
   ],
})
export class MainScreenComponent implements OnInit {
   private readonly commentsDataService = inject(CommentDataService);
   private readonly threadDataService = inject(ThreadDataService);
   private readonly essentialDataService = inject(EssentialDataService);
   private readonly liveDataService = inject(LiveDataService);
   private readonly store = inject(Store);

   // #region Properties

   private viewportScroller = inject(ViewportScroller);
   private search$ = this.store.select(MainScreenState.getSearch);
   private readonly typing$ = new Subject<void>();
   private readonly rerun$ = new BehaviorSubject(0);
   private cancelledByTyping = false;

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

   public readonly skeletonRows = [0, 1, 2];
   public readonly windowOptions: UiSegmentedOption[] = [
      { id: 'today', label: 'Ma', icon: ['fas', 'clock'] },
      { id: 'hours', label: 'Órák', icon: ['fas', 'hourglass-half'] },
   ];

   /** Slider values while dragging, so the labels follow the thumb before the value is committed. */
   public readonly hoursDraft = signal<number | null>(null);
   public readonly maxResultsDraft = signal<number | null>(null);

   /** A text search covers every thread, so the time window does not apply while it is active. */
   public readonly searching = computed(() => this.search().trim().length > 0);
   public readonly windowMode = computed(() => (this.todayOnly() ? 'today' : 'hours'));
   public readonly shownHours = computed(() => this.hoursDraft() ?? this.hoursBackward());
   public readonly shownMaxResults = computed(() => this.maxResultsDraft() ?? this.maxResults());
   public readonly windowLabel = computed(() => {
      if (this.searching()) {
         return 'Minden idő';
      }
      return this.todayOnly() ? 'Ma' : `${this.shownHours()} óra`;
   });
   public readonly threadsSubtitle = computed(() => {
      if (this.searching()) {
         return `Keresés időkorlát nélkül: „${this.search().trim()}”`;
      }
      return this.todayOnly()
         ? 'A mai nap legaktívabb thread-jei'
         : `Az elmúlt ${this.shownHours()} óra legaktívabb thread-jei`;
   });

   // #endregion Properties

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods

   public goToMentions() {
      this.viewportScroller.scrollToAnchor('mentions');
   }

   public loadComments() {
      this.lastRegorings.set([]);
      this.commentsDataService
         .getLastRegoringsStream('all', 50)
         .pipe(monitorSignal(this.regoringsMonitor), untilDestroyed(this))
         .subscribe((regoring) =>
            this.lastRegorings.update((regorings) => appendUniqueComment(regorings, regoring)),
         );
   }

   public loadThreads() {
      this.runThreadQuery(this.currentQuery())
         .pipe(untilDestroyed(this))
         .subscribe((threads) => this.lastThreads.set(threads));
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

      combineLatest([this.hoursBackward$, this.maxResults$, this.todayOnly$, this.search$, this.rerun$])
         .pipe(
            map(([hoursBackward, limit, todayOnly, search, rerun]) => ({
               query: this.buildQuery(todayOnly, hoursBackward, limit, search),
               rerun,
            })),
            // While searching, the time window is not part of the query, so changing it must not refetch.
            distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
            switchMap(({ query }) => {
               this.cancelledByTyping = false;
               return this.runThreadQuery(query).pipe(takeUntil(this.typing$));
            }),
            untilDestroyed(this),
         )
         .subscribe((threads) => {
            this.lastThreads.set(threads);
         });
   }

   public refresh(event: Subject<unknown>) {
      this.loadComments();
      this.loadThreads();
      event.next({});
   }

   public setHoursBack(hours: number) {
      this.hoursDraft.set(null);
      this.store.dispatch(new SetHoursBackward(hours));
   }

   public setMaxResults(maxResults: number) {
      this.maxResultsDraft.set(null);
      this.store.dispatch(new SetMaxResults(maxResults));
   }

   public setWindowMode(mode: string) {
      const todayOnly = mode === 'today';
      if (todayOnly !== this.todayOnly()) {
         this.store.dispatch(new SetTodayOnly(todayOnly));
      }
   }

   /** The query in flight is about to be replaced, so stop it right away instead of after the input debounce. */
   public onSearchTyping() {
      if (this.threadsMonitor().isActive) {
         this.cancelledByTyping = true;
         this.typing$.next();
      }
   }

   public onFilterValueChanged(value: string) {
      this.store.dispatch(new SetSearch(value));
      // The text ended up unchanged (e.g. a character typed and removed), so no new query started: run it again.
      if (this.cancelledByTyping) {
         this.rerun$.next(this.rerun$.value + 1);
      }
   }

   public onClearSearch() {
      this.store.dispatch(new SetSearch(''));
   }

   // #endregion Public Methods

   // #region Private Methods

   private addLiveRegoring(regoring: Comment) {
      this.lastRegorings.update((regorings) => prependUniqueComment(regorings, regoring, 50));
   }

   private buildQuery(
      todayOnly: boolean,
      hoursBackward: number,
      limit: number,
      search: string | null,
   ): ThreadListQuery {
      const term = search?.trim();
      return term ? { kind: 'search', term, limit } : { kind: 'window', todayOnly, hoursBackward, limit };
   }

   private currentQuery(): ThreadListQuery {
      return this.buildQuery(
         this.store.selectSnapshot(MainScreenState.getTodayOnly),
         this.store.selectSnapshot(MainScreenState.getHousBackward),
         this.store.selectSnapshot(MainScreenState.getMaxResults),
         this.store.selectSnapshot(MainScreenState.getSearch),
      );
   }

   private runThreadQuery(query: ThreadListQuery): Observable<Thread[]> {
      if (query.kind === 'search') {
         // Same search as the threads page: it spans all threads and streams results in as they are found.
         this.activityRange.set(null);
         return this.threadDataService.searchThreadStream(query.term, query.limit).pipe(
            scan((threads, thread) => [...threads, thread].slice(0, query.limit), [] as Thread[]),
            startWith([] as Thread[]),
            monitorSignal(this.threadsMonitor),
            catchError(() => EMPTY),
         );
      }

      const source = query.todayOnly
         ? this.threadDataService.getThreadsForToday(query.limit)
         : this.threadDataService.getLastThreads(query.hoursBackward, query.limit);
      return source.pipe(
         tap(() => this.activityRange.set(this.buildActivityRange(query.todayOnly, query.hoursBackward))),
         monitorSignal(this.threadsMonitor),
      );
   }

   /** Same window the backend used for the list: start of today, or `hoursBackward` hours back, up to now. */
   private buildActivityRange(enabledForToday: boolean, hoursBackward: number): ActivityRange {
      const end = new Date();
      return { start: enabledForToday ? startOfDay(end) : subHours(end, hoursBackward), end };
   }

   // #endregion Private Methods
}
