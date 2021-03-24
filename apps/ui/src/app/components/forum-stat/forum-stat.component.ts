import { AfterContentInit, Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IComment } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { ChartType } from '@app/types';
import { findFirst } from '@app/utils/array';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { CommentDataService } from '@services/data/comment-data.service';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { Subscription } from 'rxjs';
import { Mixin } from 'ts-mixer';

import { IHighchartsForumData } from './../../interfaces';
import { HighchartsDataService } from './../../services/data/highcharts-data.service';
import { RangeSelectorState } from './../range-selector/range-selector.component';

@Component({
   selector: 'regor-forum-stat',
   templateUrl: './forum-stat.component.html',
   styleUrls: ['./forum-stat.component.scss'],
})
export class ForumStatComponent extends Mixin(WithDispose) implements AfterContentInit {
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

   // #endregion Properties (11)

   // #region Constructors (1)

   constructor(
      private activatedRoute: ActivatedRoute,
      public persistenceService: LocalPersistenceService,
      private highchartsDataService: HighchartsDataService
   ) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get chartTitle(): string {
      return `Kommentek az elmúlt ${this.persistenceService.chartHours} órában`;
   }

   // #endregion Public Accessors (1)

   // #region Public Methods (4)

   public changeChartHours() {
      this.persistenceService.chartHours = this.persistenceService.chartHours === 24 ? 24 * 7 : 24;
      this.loadHighchartsData();
   }

   public changeChartType() {
      this.persistenceService.chartType =
         this.persistenceService.chartType === ChartType.Area ? ChartType.Line : ChartType.Area;
   }

   public ngAfterContentInit() {
      this.activatedRoute.params.pipe(this.addAsDisposable()).subscribe((params) => {
         this.comments = [];
         this.commentsLoaded = false;
         this.loadHighchartsData();
      });
   }

   // #endregion Public Methods (4)

   // #region Private Methods (1)

   private loadHighchartsData() {
      this.highchartsDataSubscrition?.unsubscribe();
      this.highchartsDataSubscrition = this.highchartsDataService
         .getForumStatistics(this.persistenceService.chartHours)
         .pipe(this.addAsDisposable(), monitor(this.statStreamMonitor))
         .subscribe((x) => (this.highchartsData = x));
   }

   // #endregion Private Methods (1)
}
