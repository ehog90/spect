import { AfterContentInit, Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IComment } from '@app/interfaces';
import { ChartType } from '@app/types';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { Observable, Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';

import { IHighchartsForumData } from './../../interfaces';
import { HighchartsDataService } from './../../services/data/highcharts-data.service';
import { RangeSelectorState } from './../range-selector/range-selector.component';
import { Select, Store } from '@ngxs/store';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ChartState } from '@app/store/chart/chart.state';
import { SetChartHours, SetChartResolution, SetChartType } from '@app/store/chart/chart.actions';

@Component({
   selector: 'regor-forum-stat',
   templateUrl: './forum-stat.component.html',
   styleUrls: ['./forum-stat.component.scss'],
})
@UntilDestroy()
export class ForumStatComponent implements AfterContentInit {
   // #region Properties (11)

   private highchartsDataSubscrition: Subscription | null = null;

   public comments: IComment[] = [];
   public commentsLoaded: boolean;
   public commentsTitle: string;
   public highchartsData: IHighchartsForumData[] = [];
   public highlights: string[] | null;
   public resolutionRangeState: RangeSelectorState = 'STABLE';
   public streamMonitor = createMonitor();
   public statStreamMonitor = createMonitor();

   @Select(ChartState.getChartType)
   chartType$: Observable<ChartType>;

   @Select(ChartState.getChartHours)
   chartHours$: Observable<number>;

   @Select(ChartState.getChartResolution)
   chartResolution$: Observable<number>;

   // #endregion Properties (11)

   // #region Constructors (1)

   constructor(
      private activatedRoute: ActivatedRoute,
      public persistenceService: LocalPersistenceService,
      private highchartsDataService: HighchartsDataService,
      private readonly store: Store,
   ) {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   // #endregion Public Accessors (1)

   // #region Public Methods (4)

   public chartResolutionChanged(value: number) {
      this.store.dispatch(new SetChartResolution(value));
   }

   public changeChartHours() {
      const hours = this.store.selectSnapshot(ChartState.getChartHours);
      this.store.dispatch(new SetChartHours(hours === 24 ? 24 * 7 : 24));
      this.loadHighchartsData();
   }

   public changeChartType() {
      const type = this.store.selectSnapshot(ChartState.getChartType);
      this.store.dispatch(new SetChartType(type === ChartType.Area ? ChartType.Line : ChartType.Area));
   }

   public ngAfterContentInit() {
      this.activatedRoute.params.pipe(untilDestroyed(this)).subscribe(() => {
         this.comments = [];
         this.commentsLoaded = false;
         this.loadHighchartsData();
      });
   }

   // #endregion Public Methods (4)

   // #region Private Methods (1)

   private loadHighchartsData() {
      const hours = this.store.selectSnapshot(ChartState.getChartHours);
      this.highchartsDataSubscrition?.unsubscribe();
      this.highchartsDataSubscrition = this.highchartsDataService
         .getForumStatistics(hours)
         .pipe(untilDestroyed(this), monitor(this.statStreamMonitor))
         .subscribe((x) => (this.highchartsData = x));
   }

   // #endregion Private Methods (1)
}
