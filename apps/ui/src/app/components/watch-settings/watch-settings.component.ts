import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { IUser, IWatchedForum } from '@app/interfaces';
import { ForumEditorDialogComponent } from '@components/forum-editor-dialog/forum-editor-dialog.component';
import { ModalWindowService } from '@services/modal-window.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { createMonitorSignal } from '@rx/stream-monitor';
import { mergeMap, take } from 'rxjs/operators';

import { WatchedForumDataService } from './../../services/data/watched-forum-data.service';
import { AccordionComponent } from '../accordion/accordion.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ForumColoringDirective } from '../../directives/forum-coloring.directive';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';

@Component({
   selector: 'regor-watch-settings',
   template: `
      <h2 class="text-primary">Megfigyelés</h2>

      <regor-accordion id="accordion-watched-forums" [expanded]="true">
         <div accordion-title><fa-icon [icon]="['fas', 'star']" class="mr-1" /> Figyelt fórumok</div>
         <div accordion-content>
            <div>
               @if (watchedForums.length === 0) {
                  <span class="text-primary">Nincs figyelt fórum.</span>
               }
               <div class="flex flex-wrap -mx-3">
                  @for (forum of watchedForums; track forum) {
                     <div class="w-full md:w-1/2 lg:w-1/3 px-3">
                        <div
                           class="card bg-dark mb-1"
                           regorForumColoring
                           [brColor]="forum.visualData.backgroundColor"
                        >
                           <div
                              class="card-header flex"
                              regorForumColoring
                              [visualData]="forum.visualData"
                              [class.strike]="forum.deactivated"
                           >
                              <h5 class="mr-2">
                                 <regor-forum-glyph
                                    class="mr-1"
                                    [showFallback]="false"
                                    [forumId]="forum.disqusID"
                                    [visualData]="forum?.visualData"
                                 />
                                 {{ forum.name }}
                              </h5>
                              ({{ forum.disqusID }})
                           </div>
                           <div
                              class="card-body"
                              regorForumColoring
                              [bgColorOpaque]="forum.visualData.backgroundColor"
                           >
                              <button
                                 (click)="removeForum(forum.disqusID)"
                                 class="btn btn-sm mr-2"
                                 regorForumColoring
                                 [brColor]="forum.visualData.backgroundColor"
                                 [fgColor]="forum.visualData.backgroundColor"
                                 [bgColorOpaque]="forum.visualData.foregroundColor"
                              >
                                 <fa-icon [icon]="['fas', 'trash']" class="mr-1" />Törlés
                              </button>
                              @if (!forum.deactivated) {
                                 <button
                                    (click)="deactivateForum(forum.disqusID)"
                                    class="btn btn-sm mr-2"
                                    regorForumColoring
                                    [brColor]="forum.visualData.backgroundColor"
                                    [fgColor]="forum.visualData.backgroundColor"
                                    [bgColorOpaque]="forum.visualData.foregroundColor"
                                 >
                                    <fa-icon [icon]="['fas', 'toggle-off']" class="mr-1" />Deaktiválás
                                 </button>
                              }
                              @if (forum.deactivated) {
                                 <button
                                    (click)="activateForum(forum.disqusID)"
                                    class="btn btn-sm mr-2"
                                    regorForumColoring
                                    [brColor]="forum.visualData.backgroundColor"
                                    [fgColor]="forum.visualData.backgroundColor"
                                    [bgColorOpaque]="forum.visualData.foregroundColor"
                                 >
                                    <fa-icon [icon]="['fas', 'toggle-on']" class="mr-1" />Aktiválás
                                 </button>
                              }
                              <button
                                 regorForumColoring
                                 [brColor]="forum.visualData.backgroundColor"
                                 [fgColor]="forum.visualData.backgroundColor"
                                 [bgColorOpaque]="forum.visualData.foregroundColor"
                                 (click)="editForum(forum)"
                                 class="btn btn-primary btn-sm"
                              >
                                 <fa-icon [icon]="['fas', 'edit']" class="mr-1" />Szerkesztés
                              </button>
                           </div>
                        </div>
                     </div>
                  }
               </div>
            </div>
         </div>
         <div accordion-footer>
            <button id="new-watched-forum" class="btn btn-primary" (click)="editForum()">
               Új figyelt fórum...
            </button>
         </div>
      </regor-accordion>
   `,
   styleUrls: ['./watch-settings.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [AccordionComponent, FaIconComponent, ForumColoringDirective, ForumGlyphComponent],
})
export class WatchSettingsComponent implements OnInit {
   private watchedForumDataService = inject(WatchedForumDataService);
   private modalWindowService = inject(ModalWindowService);
   private essentialDataService = inject(EssentialDataService);

   // #region Properties (3)

   public allUsers: IUser[] = [];
   public streamMonitor = createMonitorSignal();
   public watchedForums: IWatchedForum[] = [];

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (6)

   public activateForum(id: string) {
      this.watchedForumDataService.activateWatchedForum(id).subscribe(
         () => {
            this.getAllForums();
         },
         (_) => {},
      );
   }

   public deactivateForum(id: string) {
      this.watchedForumDataService.deactivateWatchedForum(id).subscribe(
         () => {
            this.getAllForums();
         },
         (_) => {},
      );
   }

   public editForum(watchedForum: IWatchedForum | null = null) {
      const header = watchedForum ? 'Figyelt Fórum Szerkesztése' : 'Figyelt Fórum Hozzáadása';
      const forumDialog = this.modalWindowService.showModalWindow<ForumEditorDialogComponent>(
         ForumEditorDialogComponent,
         watchedForum ? { watchedForum } : {},
         'full-dialog-opaque',
         header,
      );
      forumDialog.save
         .pipe(
            take(1),
            mergeMap((x: any) => this.watchedForumDataService.putWatchedForum(x)),
         )
         .subscribe(() => {
            this.getAllForums();
         });
   }

   public getAllForums() {
      this.essentialDataService.getEssentialData().subscribe((f) => (this.watchedForums = f.watchedForums));
   }

   public ngOnInit() {
      this.getAllForums();
   }

   public removeForum(id: string) {
      if (!confirm(`Biztosan törlöd ezt: ${id}?`)) {
         return;
      }
      this.watchedForumDataService.deleteWatchedForum(id).subscribe(
         () => {
            this.getAllForums();
         },
         (_) => {},
      );
   }

   // #endregion Public Methods (6)
}
