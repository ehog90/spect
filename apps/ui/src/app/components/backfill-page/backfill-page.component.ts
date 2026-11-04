import { Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { backfillPercent, isBackfillRunning } from '@helpers/backfill-progress.helper';
import { CommentBackfillDataService } from '@services/data/comment-backfill-data.service';
import { LiveDataService } from '@services/live-data.service';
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
      @if (progress(); as p) {
         <section
            class="bf-section bf-status"
            [class.is-running]="running()"
            [class.is-completed]="p.status === 'completed'"
            [class.is-failed]="p.status === 'failed'"
            aria-live="polite"
         >
            <div class="bf-status-header">
               <span class="bf-status-pill">
                  <span class="bf-status-dot"></span>
                  {{ statusLabel() }}
               </span>
               <span class="bf-status-meta">{{ p.updatedAt | date: 'yyyy-MM-dd HH:mm:ss' }}</span>
            </div>
            <div
               class="bf-progress"
               role="progressbar"
               aria-label="Visszatöltés állapota"
               [attr.aria-valuenow]="percent()"
               aria-valuemin="0"
               aria-valuemax="100"
            >
               <div
                  class="bf-progress-fill"
                  [class.is-indeterminate]="p.forumsTotal === 0 && running()"
                  [style.width.%]="percent()"
               ></div>
            </div>
            <div class="bf-stats">
               <div class="bf-stat">
                  <span class="bf-stat-value">{{ p.forumsCompleted }}/{{ p.forumsTotal }}</span>
                  <span class="bf-stat-label">fórum</span>
               </div>
               <div class="bf-stat">
                  <span class="bf-stat-value">{{ p.totalComments }}</span>
                  <span class="bf-stat-label">komment</span>
               </div>
               <div class="bf-stat">
                  <span class="bf-stat-value">{{ p.hours }} óra</span>
                  <span class="bf-stat-label">időablak</span>
               </div>
               <div class="bf-stat">
                  <span class="bf-stat-value">{{ p.startedAt | date: 'HH:mm' }}</span>
                  <span class="bf-stat-label">indítva</span>
               </div>
            </div>
            @if (p.forums.length) {
               <ul class="bf-forums">
                  @for (forum of p.forums; track forum.forumId) {
                     <li class="bf-forum" [class.is-done]="forum.completed">
                        <regor-forum-badge
                           [hideActions]="true"
                           [forumId]="forum.forumId"
                           [textToAppend]="forum.count"
                        />
                        <fa-icon
                           class="bf-forum-state"
                           [icon]="forum.completed ? ['fas', 'circle-check'] : ['fas', 'spinner']"
                           [animation]="forum.completed ? undefined : 'spin'"
                        />
                     </li>
                  }
               </ul>
            }
            @if (p.error) {
               <div class="bf-error" role="alert">
                  <fa-icon [icon]="['fas', 'triangle-exclamation']" />
                  <span>{{ p.error }}</span>
               </div>
            }
         </section>
      }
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
         <div
            class="bf-controls"
            [class.is-locked]="running()"
            [attr.inert]="running() || streamMonitor().isActive ? '' : null"
         >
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
         </div>
         @if (running()) {
            <p class="bf-notice">
               <fa-icon [icon]="['fas', 'spinner']" animation="spin" />
               A visszatöltés fut, új indítás a befejezése után lehetséges.
            </p>
         }
      </section>
   `,
   styleUrls: ['./backfill-page.component.scss'],
   imports: [
      LoadingDecoratorComponent,
      FormsModule,
      FaIconComponent,
      ForumBadgeComponent,
      RangeSelectorComponent,
      UiButtonComponent,
      DatePipe,
   ],
})
@UntilDestroy()
export class BackfillPageComponent {
   private readonly commentBackfillDataService = inject(CommentBackfillDataService);
   private readonly liveDataService = inject(LiveDataService);

   public readonly progress = this.liveDataService.backfillProgress;
   public readonly running = computed(() => isBackfillRunning(this.progress()));
   public readonly percent = computed(() => backfillPercent(this.progress()));
   public readonly statusLabel = computed(() => {
      switch (this.progress()?.status) {
         case 'started':
            return 'Indítás';
         case 'in_progress':
            return 'Folyamatban';
         case 'completed':
            return 'Kész';
         case 'failed':
            return 'Sikertelen';
         default:
            return '';
      }
   });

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
