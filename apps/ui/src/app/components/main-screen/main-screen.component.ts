import { Component, OnInit, inject } from '@angular/core';
import { EssentialDataService } from '@services/data/essential-data.service';
import { Observable, Subject, combineLatest } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { createMonitor, monitor } from 'rxjs-stream-monitor';

import { IComment, IThread } from './../../interfaces';
import { CommentDataService } from './../../services/data/comment-data.service';
import { ThreadDataService } from './../../services/data/thread-data.service';
import { Store } from '@ngxs/store';
import { MainScreenState } from '@app/store/main-screen/main-screen.state';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { SetHoursBackward, SetMaxResults, SetTodayOnly } from '@app/store/main-screen/main-screen.actions';
import { ViewportScroller } from '@angular/common';

@UntilDestroy()
@Component({
   selector: 'regor-main-screen',
   templateUrl: './main-screen.component.html',
   styleUrls: ['./main-screen.component.scss'],
})
export class MainScreenComponent implements OnInit {
   // #region Properties (13)

   private viewportScroller = inject(ViewportScroller);

   public hoursBackward = this.store.selectSignal(MainScreenState.getHousBackward);
   public hoursBackward$ = this.store.select(MainScreenState.getHousBackward);
   public lastRegorings: IComment[] = [];
   public lastThreads: IThread[] = [];
   public maxResults = this.store.selectSignal(MainScreenState.getMaxResults);
   public maxResults$ = this.store.select(MainScreenState.getMaxResults);
   public regorTokens: string[] = [];
   public regoringsMonitor = createMonitor();
   public targetElement: Element;
   public threadsMonitor = createMonitor();
   public todayOnly = this.store.selectSignal(MainScreenState.getTodayOnly);
   public todayOnly$ = this.store.select(MainScreenState.getTodayOnly);

   // #endregion Properties (13)

   // #region Constructors (1)

   constructor(
      private readonly commentsDataService: CommentDataService,
      private readonly threadDataService: ThreadDataService,
      private readonly essentialDataService: EssentialDataService,
      private readonly store: Store,
   ) {}

   // #endregion Constructors (1)

   // #region Public Methods (10)

   public getThreadsDataSource(
      enabledForToday: boolean,
      maxResults: number,
      hoursBackward: number,
   ): Observable<IThread[]> {
      return enabledForToday
         ? this.threadDataService.getThreadsForToday(maxResults)
         : this.threadDataService.getLastThreads(hoursBackward, maxResults);
   }

   public getThreadsQuery(enabledForToday: boolean, maxResults: number, hoursBackward: number) {
      return this.getThreadsDataSource(enabledForToday, maxResults, hoursBackward).pipe(
         monitor(this.threadsMonitor),
      );
   }

   public goToMentions() {
      this.viewportScroller.scrollToAnchor('mentions');
   }

   public loadComments() {
      this.commentsDataService
         .getLastRegorings('all', 50)
         .pipe(monitor(this.regoringsMonitor))
         .subscribe((regorings) => (this.lastRegorings = regorings));
   }

   public loadThreads(enabledForToday: boolean, maxResults: number, hoursBackward: number) {
      this.getThreadsQuery(enabledForToday, maxResults, hoursBackward).subscribe(
         (threads) => (this.lastThreads = threads),
      );
   }

   public ngOnInit(): void {
      this.targetElement = document.querySelector('html');
      this.essentialDataService
         .getRegorTokens()
         .subscribe((tokens) => (this.regorTokens = tokens.map((t) => t.token)));

      this.loadComments();

      combineLatest([this.hoursBackward$, this.maxResults$, this.todayOnly$])
         .pipe(
            untilDestroyed(this),
            switchMap(([hoursBackward, maxResults, todayOnly]) =>
               this.getThreadsQuery(todayOnly, maxResults, hoursBackward),
            ),
         )
         .subscribe((threads) => {
            this.lastThreads = threads;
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
      console.log('aaaasssa', value);
   }

   // #endregion Public Methods (10)
}
