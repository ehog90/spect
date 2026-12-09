import { AfterContentInit, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Comment } from '@app/types/comment.type';
import { WatchedForum } from '@app/types/forum.type';
import { ChartType } from '@app/types/chart.type';
import { Subscription } from 'rxjs';
import { createMonitorSignal, monitor, monitorSignal } from '@rx/stream-monitor';

import { HighchartsForumData } from '@app/types/chart.type';
import { HighchartsDataService } from './../../services/data/highcharts-data.service';
import { EssentialDataService } from './../../services/data/essential-data.service';
import { RangeSelectorState } from './../range-selector/range-selector.component';
import { Store } from '@ngxs/store';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ChartState } from '@app/store/chart/chart.state';
import {
   InvertForumsVisibility,
   SetChartHours,
   SetChartResolution,
   SetChartType,
   SetForumsVisibility,
   ToggleForumDisabled,
} from '@app/store/chart/chart.actions';
import { SettingsState } from '@app/store/settings/settings.state';
import { ToggleSunTimes } from '@app/store/settings/settings.actions';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { ForumHighchartsComponent } from '../forum-highcharts/forum-highcharts.component';
import { ForumToggleComponent } from '../forum-toggle/forum-toggle.component';
import { UiButtonComponent } from '../ui/button/ui-button.component';
import { UiSegmentedComponent, UiSegmentedOption } from '../ui/segmented/ui-segmented.component';
import { ToggleComponent } from '../toggle/toggle.component';

const MONTH_HOURS = 24 * 30;
// Roughly log-spaced, so short windows get finer steps. The slider runs up to one month.
const HOUR_STEPS = [6, 9, 12, 18, 24, 36, 48, 72, 96, 120, 168, 240, 336, 504, MONTH_HOURS];

function nearestHourIndex(hours: number): number {
   return HOUR_STEPS.reduce(
      (best, step, index) => (Math.abs(step - hours) < Math.abs(HOUR_STEPS[best] - hours) ? index : best),
      0,
   );
}

function formatHours(hours: number): string {
   if (hours === MONTH_HOURS) return '1 hónap';
   if (hours < 24) return `${hours} óra`;
   if (hours % 168 === 0) return `${hours / 168} hét`;
   if (hours % 24 === 0) return `${hours / 24} nap`;
   return `${Math.floor(hours / 24)} nap ${hours % 24} óra`;
}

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
            <regor-ui-segmented
               ariaLabel="Diagram típusa"
               [options]="chartTypeOptions"
               [selected]="chartType()"
               (selectedChange)="chartTypeChanged($event)"
               [disabled]="streamMonitor().isActive"
            />
         </div>
      </div>

      <div class="stat-controls">
         <section class="stat-section">
            <h5 class="stat-section-title">Időszak</h5>
            <regor-range-selector
               [value]="hoursIndex()"
               (valueChange)="chartHoursChanged($event)"
               [min]="0"
               [max]="hoursMaxIndex"
               [step]="1"
               [commitOnRelease]="true"
               [textTemplateStable]="hoursTextStable"
               [textTemplateDirty]="hoursTextDirty"
            />
            <ng-template let-index #hoursTextStable>
               <span class="stat-range-text"
                  >Elmúlt <b class="stat-range-value">{{ hoursLabel(index) }}</b></span
               >
            </ng-template>
            <ng-template let-index #hoursTextDirty>
               <span class="stat-range-text stat-range-dirty"
                  >Elmúlt <b class="stat-range-value">{{ hoursLabel(index) }}</b></span
               >
            </ng-template>
         </section>

         <section class="stat-section">
            <h5 class="stat-section-title">Mozgóátlag</h5>
            <regor-range-selector
               [value]="chartResolution()"
               (valueChange)="chartResolutionChanged($event)"
               [min]="1"
               [max]="60"
               [step]="1"
               [commitOnRelease]="true"
               [textTemplateStable]="textTemplateStable"
               [textTemplateDirty]="textTemplateDirty"
            />
            <ng-template let-value #textTemplateStable>
               <span class="stat-range-text"
                  >Ablak <b class="stat-range-value">{{ value }}</b> perc</span
               >
            </ng-template>
            <ng-template let-dirtyValue #textTemplateDirty>
               <span class="stat-range-text stat-range-dirty"
                  >Ablak <b class="stat-range-value">{{ dirtyValue }}</b> perc</span
               >
            </ng-template>
         </section>
      </div>

      <section class="stat-section">
         <h5 class="stat-section-title">Kommentek az elmúlt {{ hoursText() }}</h5>
         <div class="stat-sun-toggle">
            <regor-toggle
               id="statSunTimes"
               [toggleValue]="sunTimesEnabled()"
               labelToggleOn="Napkelte, napnyugta és nappali sáv látszik"
               labelToggleOff="Napkelte, napnyugta és nappali sáv rejtve"
               (changed)="toggleSunTimes()"
            />
         </div>
         @if (statForums().length) {
            @if (statBulkTogglesEnabled()) {
               <div class="stat-forum-bulk" role="group" aria-label="Fórumok tömeges kezelése">
                  <regor-ui-button (click)="showAllForums()" [icon]="['fas', 'eye']">Mind be</regor-ui-button>
                  <regor-ui-button (click)="hideAllForums()" [icon]="['fas', 'eye-slash']">
                     Mind ki
                  </regor-ui-button>
                  <regor-ui-button (click)="invertForums()" [icon]="['fas', 'arrows-rotate']">
                     Invertálás
                  </regor-ui-button>
               </div>
            }
            <div class="stat-forums" role="group" aria-label="Fórumok megjelenítése">
               @for (forum of statForums(); track forum.disqusID) {
                  <regor-forum-toggle
                     [forum]="forum"
                     [active]="!hiddenForumIds().includes(forum.disqusID)"
                     (toggled)="toggleForum(forum.disqusID)"
                  />
               }
            </div>
         }
         <regor-forum-highcharts
            [loading]="statStreamMonitor().isActive"
            [type]="chartType()"
            [originalData]="populatedForumData()"
            [resolution]="chartResolution()"
            [hours]="chartHours()"
         />
      </section>
   `,
   styleUrls: ['./forum-stat.component.scss'],
   imports: [
      FaIconComponent,
      RangeSelectorComponent,
      ForumHighchartsComponent,
      ForumToggleComponent,
      UiButtonComponent,
      UiSegmentedComponent,
      ToggleComponent,
   ],
})
@UntilDestroy()
export class ForumStatComponent implements AfterContentInit {
   private activatedRoute = inject(ActivatedRoute);
   private essentialDataService = inject(EssentialDataService);
   private highchartsDataService = inject(HighchartsDataService);
   private readonly store = inject(Store);

   // #region Properties (14)

   private highchartsDataSubscrition: Subscription | null = null;

   public chartHours = this.store.selectSignal(ChartState.getChartHours);
   public chartType = this.store.selectSignal(ChartState.getChartType);
   public readonly chartTypeOptions: UiSegmentedOption[] = [
      { id: ChartType.Line, label: 'Vonal', icon: ['fas', 'chart-line'] },
      { id: ChartType.Spline, label: 'Görbe', icon: ['fas', 'arrow-trend-up'] },
      { id: ChartType.Area, label: 'Terület', icon: ['fas', 'chart-area'] },
      { id: ChartType.Areaspline, label: 'Görbe terület', icon: ['fas', 'water'] },
      { id: ChartType.Column, label: 'Oszlop', icon: ['fas', 'chart-column'] },
   ];
   public chartResolution = this.store.selectSignal(ChartState.getChartResolution);
   public comments: Comment[] = [];
   public commentsLoaded: boolean;
   public commentsTitle: string;
   public readonly hiddenForumIds = this.store.selectSignal(ChartState.getHiddenForumIds);
   public highchartsData = signal<HighchartsForumData[]>([]);
   public highlights: string[] | null;
   public resolutionRangeState: RangeSelectorState = 'STABLE';
   public statStreamMonitor = createMonitorSignal();
   public streamMonitor = createMonitorSignal();
   public readonly watchedForums = toSignal(this.essentialDataService.getWatchedForums(), {
      initialValue: [] as WatchedForum[],
   });

   public readonly populatedForumData = computed(() =>
      this.highchartsData().filter((serie) => serie.data.some(([, value]) => value > 0)),
   );

   public readonly statForums = computed(() => {
      const datasetKeys = new Set(this.populatedForumData().map((serie) => serie.key));
      return this.watchedForums().filter((forum) => datasetKeys.has(forum.disqusID));
   });

   public readonly statForumIds = computed(() => this.statForums().map((forum) => forum.disqusID));
   public readonly statBulkTogglesEnabled = this.store.selectSignal(SettingsState.getStatBulkTogglesEnabled);
   public readonly sunTimesEnabled = this.store.selectSignal(SettingsState.getSunTimesEnabled);
   public readonly hoursIndex = computed(() => nearestHourIndex(this.chartHours()));
   public readonly hoursMaxIndex = HOUR_STEPS.length - 1;
   public readonly hoursText = computed(() => formatHours(this.chartHours()));

   // #endregion Properties (14)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (5)

   public chartHoursChanged(index: number) {
      this.store.dispatch(new SetChartHours(HOUR_STEPS[index]));
      this.loadHighchartsData();
   }

   public hoursLabel(index: number): string {
      return formatHours(HOUR_STEPS[index]);
   }

   public chartTypeChanged(id: string) {
      this.store.dispatch(new SetChartType(id as ChartType));
   }

   public chartResolutionChanged(value: number) {
      this.store.dispatch(new SetChartResolution(value));
   }

   public hideAllForums() {
      this.store.dispatch(new SetForumsVisibility(this.statForumIds(), false));
   }

   public invertForums() {
      this.store.dispatch(new InvertForumsVisibility(this.statForumIds()));
   }

   public toggleSunTimes() {
      this.store.dispatch(new ToggleSunTimes());
   }

   public ngAfterContentInit() {
      this.activatedRoute.params.pipe(untilDestroyed(this)).subscribe(() => {
         this.comments = [];
         this.commentsLoaded = false;
         this.loadHighchartsData();
      });
   }

   public showAllForums() {
      this.store.dispatch(new SetForumsVisibility(this.statForumIds(), true));
   }

   public toggleForum(forumId: string) {
      this.store.dispatch(new ToggleForumDisabled(forumId));
   }

   // #endregion Public Methods (5)

   // #region Private Methods (1)

   private loadHighchartsData() {
      const hours = this.store.selectSnapshot(ChartState.getChartHours);
      this.highchartsDataSubscrition?.unsubscribe();
      this.highchartsDataSubscrition = this.highchartsDataService
         .getForumStatistics(hours)
         .pipe(untilDestroyed(this), monitorSignal(this.statStreamMonitor))
         .subscribe((x) => this.highchartsData.set(x));
   }

   // #endregion Private Methods (1)
}
