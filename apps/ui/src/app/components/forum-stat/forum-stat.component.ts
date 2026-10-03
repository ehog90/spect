import { AfterContentInit, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IComment } from '@app/interfaces';
import { ChartType } from '@app/types';
import { Subscription } from 'rxjs';
import { createMonitorSignal, monitor, monitorSignal } from 'rxjs-stream-monitor';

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
import { UiButtonComponent } from '../ui/button/ui-button.component';

@Component({
   selector: 'regor-forum-stat',
   template: `
      <h2 class="stat-title">Statisztikák</h2>

      <div class="stat-toolbar">
         <div class="stat-toolbar-status">
            @if (streamMonitor().isActive || statStreamMonitor().isActive) {
               <fa-icon [icon]="['fas', 'spinner']" animation="spin" class="stat-spinner" />
            }
         </div>
         <div class="stat-toolbar-actions">
            @if (!streamMonitor().isActive) {
               <regor-ui-button (click)="changeChartHours()" [icon]="['fas', 'calendar']">
                  {{ chartHours() === 24 ? '1 hetes' : '24 órás' }} nézet…
               </regor-ui-button>
               <regor-ui-button (click)="changeChartType()" [icon]="['fas', 'pencil-alt']">
                  Stílusváltás
               </regor-ui-button>
            }
         </div>
      </div>

      <section class="stat-section">
         <h5 class="stat-section-title">Mozgóátlag beállítása</h5>
         <regor-range-selector
            [value]="chartResolution()"
            (valueChange)="chartResolutionChanged($event)"
            [min]="1"
            [max]="60"
            [step]="1"
            [textTemplateStable]="textTemplateStable"
            [textTemplateDirty]="textTemplateDirty"
         />
         <ng-template let-value #textTemplateStable>
            <span class="stat-range-text"
               >Mozgóátlag <b>{{ value }}</b> perc</span
            >
         </ng-template>
         <ng-template let-dirtyValue #textTemplateDirty>
            <span class="stat-range-text stat-range-dirty"
               >Mozgóátlag: <b>{{ dirtyValue }}</b> perc</span
            >
         </ng-template>
      </section>

      <section class="stat-section">
         <h5 class="stat-section-title">Kommentek az elmúlt {{ chartHours() }} órában</h5>
         <regor-forum-highcharts
            [loading]="statStreamMonitor().isActive"
            [type]="chartType()"
            [originalData]="highchartsData"
            [resolution]="chartResolution()"
            [hours]="chartHours()"
         />
      </section>
   `,
   styleUrls: ['./forum-stat.component.scss'],
   imports: [FaIconComponent, RangeSelectorComponent, ForumHighchartsComponent, UiButtonComponent],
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
   public statStreamMonitor = createMonitorSignal();
   public streamMonitor = createMonitorSignal();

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
         .pipe(untilDestroyed(this), monitorSignal(this.statStreamMonitor))
         .subscribe((x) => (this.highchartsData = x));
   }

   // #endregion Private Methods (1)
}
