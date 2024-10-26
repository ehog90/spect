import { AfterContentInit, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IComment } from '@app/interfaces';
import { ChartType } from '@app/types';
import { Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';

import { IHighchartsForumData } from './../../interfaces';
import { HighchartsDataService } from './../../services/data/highcharts-data.service';
import { RangeSelectorState } from './../range-selector/range-selector.component';
import { Store } from '@ngxs/store';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ChartState } from '@app/store/chart/chart.state';
import { SetChartHours, SetChartResolution, SetChartType } from '@app/store/chart/chart.actions';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { ForumHighchartsComponent } from '../forum-highcharts/forum-highcharts.component';

@Component({
   selector: 'regor-forum-stat',
   templateUrl: './forum-stat.component.html',
   styleUrls: ['./forum-stat.component.scss'],
   standalone: true,
   imports: [FaIconComponent, RangeSelectorComponent, ForumHighchartsComponent],
})
@UntilDestroy()
export class ForumStatComponent implements AfterContentInit {
   private activatedRoute = inject(ActivatedRoute);
   private highchartsDataService = inject(HighchartsDataService);
   private readonly store = inject(Store);

   // #region Properties (12)

   private highchartsDataSubscrition: Subscription | null = null;

   public chartHours = this.store.selectSignal(ChartState.getChartHours);
   public chartType = this.store.selectSignal(ChartState.getChartType);
   public chartResolution = this.store.selectSignal(ChartState.getChartResolution);
   public comments: IComment[] = [];
   public commentsLoaded: boolean;
   public commentsTitle: string;
   public highchartsData: IHighchartsForumData[] = [];
   public highlights: string[] | null;
   public resolutionRangeState: RangeSelectorState = 'STABLE';
   public statStreamMonitor = createMonitor();
   public streamMonitor = createMonitor();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (12)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (4)

   public changeChartHours() {
      const hours = this.store.selectSnapshot(ChartState.getChartHours);
      this.store.dispatch(new SetChartHours(hours === 24 ? 24 * 7 : 24));
      this.loadHighchartsData();
   }

   public changeChartType() {
      const type = this.store.selectSnapshot(ChartState.getChartType);
      this.store.dispatch(new SetChartType(type === ChartType.Area ? ChartType.Line : ChartType.Area));
   }

   public chartResolutionChanged(value: number) {
      this.store.dispatch(new SetChartResolution(value));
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
