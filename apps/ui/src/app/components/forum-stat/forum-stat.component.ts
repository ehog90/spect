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
   template: `
      <h2 class="text-primary">Statisztikák</h2>

      <div class="card bg-dark text-primary">
         <div class="card-body">
            <div class="row">
               <div class="col-12 col-md-6">
                  @if (streamMonitor.isActive) {
                     <button class="btn btn-secondary">Töltés...</button>
                  }
               </div>
               <div class="col-12 col-md-6 d-flex justify-content-md-end">
                  @if (!streamMonitor.isActive) {
                     <button
                        type="button"
                        class="btn btn-sm btn-primary mt-1 mt-md-0 me-1"
                        (click)="changeChartHours()"
                     >
                        <fa-icon [icon]="['fas', 'calendar']" class="me-1"></fa-icon>
                        {{ chartHours() === 24 ? '1 hetes' : '24 órás ' }}
                        nézet…
                     </button>
                  }
                  @if (!streamMonitor.isActive) {
                     <button
                        type="button"
                        class="btn btn-sm btn-primary mt-1 mt-md-0 me-1"
                        (click)="changeChartType()"
                     >
                        <fa-icon [icon]="['fas', 'pencil-alt']" class="me-1"></fa-icon>
                        Stílusváltás
                     </button>
                  }
               </div>
            </div>
         </div>
      </div>
      <div class="card bg-dark text-primary mt-3">
         <div class="card-header">
            <h5>Mozgóátlag beállítása</h5>
         </div>
         <div class="card-body">
            <regor-range-selector
               [value]="chartResolution()"
               (valueChange)="chartResolutionChanged($event)"
               [min]="1"
               [max]="60"
               [step]="1"
               [textTemplateStable]="textTemplateStable"
               [textTemplateDirty]="textTemplateDirty"
            ></regor-range-selector>
            <ng-template let-value #textTemplateStable>
               <span class="text-primary">
                  Mozgóátlag <b>{{ value }}</b> perc
               </span>
            </ng-template>
            <ng-template let-dirtyValue #textTemplateDirty>
               <span class="text-secondary"
                  >Mozgóátlag: <b>{{ dirtyValue }}</b> perc</span
               >
            </ng-template>
         </div>
      </div>
      <div class="card bg-dark text-primary mt-3">
         <div class="card-header">
            <h5>Kommentek az elmúlt {{ chartHours() }} órában</h5>
         </div>
         <div class="card-body">
            <regor-forum-highcharts
               [loading]="statStreamMonitor.isActive"
               [type]="chartType()"
               [originalData]="highchartsData"
               [resolution]="chartResolution()"
               [hours]="chartHours()"
               [type]="chartType()"
            ></regor-forum-highcharts>
         </div>
      </div>
   `,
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
