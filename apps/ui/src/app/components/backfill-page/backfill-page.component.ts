import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { isBackfillRunning } from '@helpers/backfill-progress.helper';
import { CommentBackfillDataService } from '@services/data/comment-backfill-data.service';
import { HighchartsDataService } from '@services/data/highcharts-data.service';
import { LiveDataService } from '@services/live-data.service';
import { catchError, map, of } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';
import { FormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { UiButtonComponent } from '../ui/button/ui-button.component';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';
import { BackfillProgressPanelComponent } from '../backfill-progress-panel/backfill-progress-panel.component';
import { OutdatedUsersBackfillPanelComponent } from '../outdated-users-backfill-panel/outdated-users-backfill-panel.component';
import { OutdatedUsersHistoryChartComponent } from '../outdated-users-history-chart/outdated-users-history-chart.component';

@Component({
   selector: 'regor-backfill-page',
   template: `
      <h2 class="bf-title">Kommentek visszatöltése</h2>
      <section class="bf-section">
         <div class="bf-section-header">
            <h5 class="bf-section-title"><fa-icon [icon]="['fas', 'download']" />Visszatöltés</h5>
            <button
               type="button"
               class="bf-icon-btn"
               (click)="rangeMode = !rangeMode"
               [disabled]="running()"
               [title]="rangeMode ? 'Kézi bevitel' : 'Csúszka'"
            >
               <fa-icon [icon]="['fas', rangeMode ? 'keyboard' : 'sliders-h']" />
            </button>
         </div>
         <div class="bf-stage">
         <div
            class="bf-controls"
            [class.is-locked]="running()"
            [class.is-loading]="streamMonitor().isActive"
            [attr.inert]="running() || streamMonitor().isActive ? '' : null"
         >
            @if (rangeMode) {
               <regor-range-selector
                  [value]="hours"
                  (valueChange)="hours = $event"
                  [min]="1"
                  [max]="168"
                  [textTemplateStable]="textStable"
                  [textTemplateDirty]="textDirty"
               />
               <ng-template let-v #textStable>
                  <span class="bf-range-label"
                     >Elmúlt <b>{{ v }}</b> óra</span
                  >
               </ng-template>
               <ng-template let-v #textDirty>
                  <span class="bf-range-label bf-range-label-dirty"
                     >Elmúlt <b>{{ v }}</b> óra</span
                  >
               </ng-template>
               <div class="bf-submit-row">
                  <regor-ui-button [icon]="['fas', 'download']" (click)="initiateBackfill()">
                     Visszatöltés
                  </regor-ui-button>
               </div>
            } @else {
               <div class="bf-row">
                  <span class="bf-label">Elmúlt adott óraszám</span>
                  <div class="bf-input">
                     <input type="number" class="bf-number-input" [(ngModel)]="hours" />
                     <button
                        type="button"
                        class="bf-icon-btn"
                        (click)="initiateBackfill()"
                        title="Visszatöltés"
                     >
                        <fa-icon [icon]="['fas', 'download']" />
                     </button>
                  </div>
               </div>
            }
         </div>
         @if (streamMonitor().isActive) {
            <div class="bf-loader">
               <regor-loading-decorator [streamMonitor]="streamMonitor()" />
            </div>
         }
         </div>
         <p
            class="bf-notice"
            [class.is-hidden]="!running()"
            [attr.aria-hidden]="!running()"
         >
            <fa-icon [icon]="['fas', 'spinner']" animation="spin" />
            A visszatöltés fut, új indítás a befejezése után lehetséges.
         </p>
      </section>
      @if (progress(); as p) {
         <regor-backfill-progress-panel [progress]="p" />
      }
      @if (outdatedUsersProgress(); as o) {
         <regor-outdated-users-backfill-panel [progress]="o" />
      } @else {
         <section class="bf-section bf-empty">
            <h5 class="bf-section-title">
               <fa-icon [icon]="['fas', 'user-clock']" />               Felhasználói adatok visszatöltése
            </h5>
                           <p class="bf-empty-text">Jelenleg nincs folyamatban a felhasználói adatok visszatöltése.</p>
         </section>
      }
      <section class="bf-section">
         <h5 class="bf-section-title">
            <fa-icon [icon]="['fas', 'chart-line']" />Korábbi felhasználói visszatöltések
         </h5>
         <regor-outdated-users-history-chart [series]="snapshotSeries()" />
      </section>
   `,
   styleUrls: ['./backfill-page.component.scss'],
   imports: [
      LoadingDecoratorComponent,
      FormsModule,
      FaIconComponent,
      RangeSelectorComponent,
      UiButtonComponent,
      BackfillProgressPanelComponent,
      OutdatedUsersBackfillPanelComponent,
      OutdatedUsersHistoryChartComponent,
   ],
})
@UntilDestroy()
export class BackfillPageComponent {
   private readonly commentBackfillDataService = inject(CommentBackfillDataService);
   private readonly liveDataService = inject(LiveDataService);
   private readonly highchartsDataService = inject(HighchartsDataService);

   public readonly snapshotSeries = toSignal(
      this.highchartsDataService.getOutdatedUsersSnapshotSeries().pipe(
         map((response) => response.series),
         catchError(() => of([])),
      ),
      { initialValue: null },
   );

   public readonly progress = this.liveDataService.backfillProgress;
   public readonly outdatedUsersProgress = this.liveDataService.outdatedUsersBackfillProgress;
   public readonly running = computed(() => isBackfillRunning(this.progress()));

   public streamMonitor = createMonitorSignal();
   public hours = 10;
   public rangeMode = true;

   public initiateBackfill() {
      if (this.running()) {
         return;
      }
      this.commentBackfillDataService
         .backfillCommentsAsync(this.hours)
         .pipe(untilDestroyed(this), monitorSignal(this.streamMonitor))
         .subscribe();
   }
}
