import { Component, computed, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { backfillPercent, isBackfillRunning } from '@helpers/backfill-progress.helper';
import { BackfillProgressMessage } from '@app/types/backfill.type';
import { ForumBadgeComponent } from '../forum-badge/forum-badge.component';

@Component({
   selector: 'regor-backfill-progress-panel',
   template: `
      <section class="bf-status" [class.is-running]="running()" aria-live="polite">
         <div class="bf-status-header">
            <span class="bf-status-pill">
               <span class="bf-status-dot"></span>
               {{ statusLabel() }}
            </span>
            <span class="bf-status-meta">{{ progress().updatedAt | date: 'yyyy-MM-dd HH:mm:ss' }}</span>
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
               [class.is-indeterminate]="progress().forumsTotal === 0 && running()"
               [style.width.%]="percent()"
            ></div>
         </div>
         <div class="bf-stats">
            <div class="bf-stat">
               <span class="bf-stat-value">{{ progress().forumsCompleted }}/{{ progress().forumsTotal }}</span>
               <span class="bf-stat-label">fórum</span>
            </div>
            <div class="bf-stat">
               <span class="bf-stat-value">{{ progress().totalComments }}</span>
               <span class="bf-stat-label">komment</span>
            </div>
            <div class="bf-stat">
               <span class="bf-stat-value">{{ progress().hours }} óra</span>
               <span class="bf-stat-label">időablak</span>
            </div>
            <div class="bf-stat">
               <span class="bf-stat-value">{{ progress().startedAt | date: 'HH:mm' }}</span>
               <span class="bf-stat-label">indítva</span>
            </div>
         </div>
         @if (progress().forums.length) {
            <ul class="bf-forums">
               @for (forum of progress().forums; track forum.forumId) {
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
         @if (progress().error) {
            <div class="bf-error" role="alert">
               <fa-icon [icon]="['fas', 'triangle-exclamation']" />
               <span>{{ progress().error }}</span>
            </div>
         }
      </section>
   `,
   styleUrls: ['./backfill-progress-panel.component.scss'],
   imports: [FaIconComponent, ForumBadgeComponent, DatePipe],
})
export class BackfillProgressPanelComponent {
   public readonly progress = input.required<BackfillProgressMessage>();
   public readonly running = computed(() => isBackfillRunning(this.progress()));
   public readonly percent = computed(() => backfillPercent(this.progress()));
   public readonly statusLabel = computed(() => {
      switch (this.progress().status) {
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
}
