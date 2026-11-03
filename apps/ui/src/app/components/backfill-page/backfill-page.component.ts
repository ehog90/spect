import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { IBackfillResult } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { CommentBackfillDataService } from '@services/data/comment-backfill-data.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';
import { FormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ForumBadgeComponent } from '../forum-badge/forum-badge.component';
import { UiButtonComponent } from '../ui/button/ui-button.component';
import { RangeSelectorComponent } from '../range-selector/range-selector.component';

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
               [title]="rangeMode ? 'Kézi bevitel' : 'Csúszka'"
            >
               <fa-icon [icon]="['fas', rangeMode ? 'keyboard' : 'sliders-h']" />
            </button>
         </div>
         @if (streamMonitor().isActive) {
            <regor-loading-decorator [streamMonitor]="streamMonitor()" />
         }
         @if (!streamMonitor().isActive) {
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
         }
         @if (backfillResult && !streamMonitor().isActive) {
            <div class="bf-badges">
               @for (backfilled of backfillResult.backfilled; track backfilled) {
                  <regor-forum-badge
                     [hideActions]="true"
                     [forumId]="backfilled.forumId"
                     [textToAppend]="backfilled.count"
                  />
               }
            </div>
         }
      </section>
   `,
   styleUrls: ['./backfill-page.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [
      LoadingDecoratorComponent,
      FormsModule,
      FaIconComponent,
      ForumBadgeComponent,
      RangeSelectorComponent,
      UiButtonComponent,
   ],
})
@UntilDestroy()
export class BackfillPageComponent {
   private readonly commentBackfillDataService = inject(CommentBackfillDataService);

   public streamMonitor = createMonitorSignal();
   public hours = 10;
   public rangeMode = true;
   public backfillResult: IBackfillResult | null = null;

   constructor() {}

   public initiateBackfill() {
      this.commentBackfillDataService
         .backfillCommentsAsync(this.hours)
         .pipe(untilDestroyed(this), monitorSignal(this.streamMonitor))
         .subscribe((result) => (this.backfillResult = result));
   }
}
