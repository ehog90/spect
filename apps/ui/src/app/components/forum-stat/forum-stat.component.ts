import { AfterContentInit, Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IComment, IWatchRule } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { ChartType } from '@app/types';
import { findFirst } from '@app/utils/array';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';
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
   public selectedWatchRule: IWatchRule;
   public streamMonitor = createMonitor();
   public watchRuleSlug: string;
   public watchRules: IWatchRule[] = [];

   // #endregion Properties (11)

   // #region Constructors (1)

   constructor(
      private activatedRoute: ActivatedRoute,
      private backendService: BackendService,
      private commentDataService: CommentDataService,
      public persistenceService: LocalPersistenceService,
      private highchartsDataService: HighchartsDataService
   ) {
      super();
      this.backendService.getWatchRules().subscribe((wr) => (this.watchRules = wr));
   }

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get selectedWatchRuleTitle() {
      if (this.watchRuleSlug == 'all') {
         return 'Összes komment';
      }
      return findFirst(this.watchRules, (r) => r.slug == this.watchRuleSlug)?.name;
   }

   public get chartTitle(): string {
      return `${this.selectedWatchRuleTitle} az elmúlt ${this.persistenceService.chartHours} órában`;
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

   public loadLastComments() {
      this.comments = [];
      this.commentDataService
         .getCommentsForWatchRule(this.watchRuleSlug)
         .pipe(monitor(this.streamMonitor))
         .subscribe((comments) => {
            this.comments = comments;
            this.commentsLoaded = true;
            this.commentsTitle = 'Utolsó 100 komment az elmúlt két hétben';
         });
   }

   public ngAfterContentInit() {
      this.activatedRoute.params.pipe(this.addAsDisposable()).subscribe((params) => {
         this.watchRuleSlug = params.slug;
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
         .getForumStatistics(this.persistenceService.chartHours, this.watchRuleSlug)
         .pipe(this.addAsDisposable())
         .subscribe((x) => (this.highchartsData = x));
   }

   // #endregion Private Methods (1)
}
