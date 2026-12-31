import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AiPipelineStep, WatchedForum } from '@app/types/forum.type';
import { ForumEditorDialogComponent } from '@components/forum-editor-dialog/forum-editor-dialog.component';
import { ModalWindowService } from '@services/modal-window.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { mergeMap, take } from 'rxjs/operators';

import { WatchedForumDataService } from './../../services/data/watched-forum-data.service';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { ToggleComponent } from '../toggle/toggle.component';
import { UiButtonComponent } from '../ui/button/ui-button.component';
import { WatchedForumCardComponent } from './watched-forum-card/watched-forum-card.component';

type ForumGroup = {
   key: 'active' | 'inactive';
   title: string;
   icon: IconProp;
   forums: WatchedForum[];
};

/** The spect-ai-pipeline steps, each with a switch on every forum card. A new step needs only an entry here. */
const AI_PIPELINE_STEPS: { key: AiPipelineStep; labelOn: string; labelOff: string }[] = [
   { key: 'geolocation', labelOn: 'Geolokáció', labelOff: 'Nincs geolokáció' },
];

@Component({
   selector: 'regor-watch-settings',
   template: `
      <h2 class="ws-title">Megfigyelés</h2>

      <div class="ws-toolbar">
         <span class="ws-summary">
            <fa-icon [icon]="['fas', 'star']" />{{ watchedForums().length }} figyelt fórum
         </span>
         <regor-ui-button
            id="new-watched-forum"
            variant="primary"
            [icon]="['fas', 'plus']"
            (click)="editForum()"
         >
            Új figyelt fórum
         </regor-ui-button>
      </div>

      @if (streamMonitor().isActive) {
         <div class="shimmer" aria-hidden="true"></div>
      } @else {
         @if (loaded() && watchedForums().length === 0) {
            <section class="ws-section">
               <div class="ws-empty">
                  <fa-icon [icon]="['fas', 'star']" class="ws-empty-icon" />
                  <span>Nincs figyelt fórum.</span>
               </div>
            </section>
         }
         @for (group of groups(); track group.key) {
            <section class="ws-section" [id]="'watched-forums-' + group.key">
               <h5 class="ws-section-title">
                  <fa-icon [icon]="group.icon" />{{ group.title }}
                  <span class="ws-count">{{ group.forums.length }}</span>
               </h5>
               <div class="ws-grid">
                  @for (forum of group.forums; track forum.disqusID) {
                     <regor-watched-forum-card [forum]="forum">
                        <regor-toggle
                           class="ws-toggle"
                           [id]="'ws-active-' + forum.disqusID"
                           [toggleValue]="!forum.deactivated"
                           labelToggleOn="Aktív"
                           labelToggleOff="Inaktív"
                           (changed)="toggleForum(forum)"
                        />
                        @for (step of aiPipelineSteps; track step.key) {
                           <regor-toggle
                              class="ws-toggle"
                              [id]="'ws-ai-' + step.key + '-' + forum.disqusID"
                              [toggleValue]="!!forum.aiPipeline?.[step.key]"
                              [labelToggleOn]="step.labelOn"
                              [labelToggleOff]="step.labelOff"
                              (changed)="toggleAiPipelineStep(forum, step.key)"
                           />
                        }
                        <span class="ws-spacer"></span>
                        <regor-ui-button [icon]="['fas', 'edit']" (click)="editForum(forum)">
                           Szerkesztés
                        </regor-ui-button>
                        <regor-ui-button
                           variant="danger"
                           [icon]="['fas', 'trash']"
                           (click)="removeForum(forum.disqusID)"
                        >
                           Törlés
                        </regor-ui-button>
                     </regor-watched-forum-card>
                  }
               </div>
            </section>
         }
      }
   `,
   styleUrls: ['./watch-settings.component.scss'],
   imports: [
      FaIconComponent,
      ToggleComponent,
      UiButtonComponent,
      WatchedForumCardComponent,
   ],
})
export class WatchSettingsComponent implements OnInit {
   public readonly aiPipelineSteps = AI_PIPELINE_STEPS;

   private watchedForumDataService = inject(WatchedForumDataService);
   private modalWindowService = inject(ModalWindowService);
   private essentialDataService = inject(EssentialDataService);

   // #region Properties (4)

   public readonly groups = computed<ForumGroup[]>(() => {
      const forums = this.watchedForums();
      return [
         {
            key: 'active',
            title: 'Aktív fórumok',
            icon: ['fas', 'toggle-on'],
            forums: forums.filter((forum) => !forum.deactivated),
         },
         {
            key: 'inactive',
            title: 'Inaktív fórumok',
            icon: ['fas', 'toggle-off'],
            forums: forums.filter((forum) => forum.deactivated),
         },
      ].filter((group) => group.forums.length > 0) as ForumGroup[];
   });
   public readonly loaded = signal(false);
   public streamMonitor = createMonitorSignal();
   public readonly watchedForums = signal<WatchedForum[]>([]);

   // #endregion Properties (4)

   // #region Public Methods (6)

   public toggleForum(forum: WatchedForum) {
      const request = forum.deactivated
         ? this.watchedForumDataService.activateWatchedForum(forum.disqusID)
         : this.watchedForumDataService.deactivateWatchedForum(forum.disqusID);
      request.subscribe({
         next: () => this.getAllForums(),
         error: () => this.getAllForums(),
      });
   }

   public toggleAiPipelineStep(forum: WatchedForum, step: AiPipelineStep) {
      const enabled = !forum.aiPipeline?.[step];
      this.watchedForumDataService.setAiPipelineStep(forum.disqusID, step, enabled).subscribe({
         next: () => this.getAllForums(),
         error: () => this.getAllForums(),
      });
   }

   public editForum(watchedForum: WatchedForum | null = null) {
      const header = watchedForum ? 'Figyelt Fórum Szerkesztése' : 'Figyelt Fórum Hozzáadása';
      const forumDialog = this.modalWindowService.showModalWindow<ForumEditorDialogComponent>(
         ForumEditorDialogComponent,
         watchedForum ? { watchedForum } : {},
         'md',
         header,
         false,
      );
      forumDialog.save
         .pipe(
            take(1),
            mergeMap((forum) => this.watchedForumDataService.putWatchedForum(forum)),
         )
         .subscribe(() => {
            this.getAllForums();
         });
   }

   public getAllForums() {
      // The loader replaces the content, so only show it on the first load.
      const request = this.essentialDataService.getEssentialData();
      (this.loaded() ? request : request.pipe(monitorSignal(this.streamMonitor))).subscribe((f) => {
         this.watchedForums.set(f.watchedForums);
         this.loaded.set(true);
      });
   }

   public ngOnInit() {
      this.getAllForums();
   }

   public removeForum(id: string) {
      if (!confirm(`Biztosan törlöd ezt: ${id}?`)) {
         return;
      }
      this.watchedForumDataService.deleteWatchedForum(id).subscribe({
         next: () => this.getAllForums(),
         error: () => this.getAllForums(),
      });
   }

   // #endregion Public Methods (6)
}
