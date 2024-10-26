import { Component, OnInit, inject } from '@angular/core';
import { IUser, IWatchedForum } from '@app/interfaces';
import { ForumEditorDialogComponent } from '@components/forum-editor-dialog/forum-editor-dialog.component';
import { FullScreenDialogWrapperComponent } from '@components/full-screen-dialog-wrapper/full-screen-dialog-wrapper';
import { EssentialDataService } from '@services/data/essential-data.service';
import { BsModalService } from 'ngx-bootstrap/modal';
import { createMonitor } from 'rxjs-stream-monitor';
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
         <div accordion-title><fa-icon [icon]="['fas', 'star']" class="me-1"></fa-icon> Figyelt fórumok</div>
         <div accordion-content>
            <div>
               @if (watchedForums.length === 0) {
                  <span class="text-primary">Nincs figyelt fórum.</span>
               }
               <div class="row">
                  @for (forum of watchedForums; track forum) {
                     <div class="col-12 col-md-6 col-lg-4">
                        <div
                           class="card bg-dark mb-1"
                           regorForumColoring
                           [brColor]="forum.visualData.backgroundColor"
                        >
                           <div
                              class="card-header d-flex"
                              regorForumColoring
                              [visualData]="forum.visualData"
                              [class.strike]="forum.deactivated"
                           >
                              <h5 class="me-2">
                                 <regor-forum-glyph
                                    class="me-1"
                                    [showFallback]="false"
                                    [forumId]="forum.disqusID"
                                    [visualData]="forum?.visualData"
                                 ></regor-forum-glyph>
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
                                 class="btn btn-sm me-2"
                                 regorForumColoring
                                 [brColor]="forum.visualData.backgroundColor"
                                 [fgColor]="forum.visualData.backgroundColor"
                                 [bgColorOpaque]="forum.visualData.foregroundColor"
                              >
                                 <fa-icon [icon]="['fas', 'trash']" class="me-1"></fa-icon>Törlés
                              </button>
                              @if (!forum.deactivated) {
                                 <button
                                    (click)="deactivateForum(forum.disqusID)"
                                    class="btn btn-sm me-2"
                                    regorForumColoring
                                    [brColor]="forum.visualData.backgroundColor"
                                    [fgColor]="forum.visualData.backgroundColor"
                                    [bgColorOpaque]="forum.visualData.foregroundColor"
                                 >
                                    <fa-icon [icon]="['fas', 'toggle-off']" class="me-1"></fa-icon>Deaktiválás
                                 </button>
                              }
                              @if (forum.deactivated) {
                                 <button
                                    (click)="activateForum(forum.disqusID)"
                                    class="btn btn-sm me-2"
                                    regorForumColoring
                                    [brColor]="forum.visualData.backgroundColor"
                                    [fgColor]="forum.visualData.backgroundColor"
                                    [bgColorOpaque]="forum.visualData.foregroundColor"
                                 >
                                    <fa-icon [icon]="['fas', 'toggle-on']" class="me-1"></fa-icon>Aktiválás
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
                                 <fa-icon [icon]="['fas', 'edit']" class="me-1"></fa-icon>Szerkesztés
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
   standalone: true,
   imports: [AccordionComponent, FaIconComponent, ForumColoringDirective, ForumGlyphComponent],
})
export class WatchSettingsComponent implements OnInit {
   private watchedForumDataService = inject(WatchedForumDataService);
   private bsModalService = inject(BsModalService);
   private essentialDataService = inject(EssentialDataService);

   // #region Properties (3)

   public allUsers: IUser[] = [];
   public streamMonitor = createMonitor();
   public watchedForums: IWatchedForum[] = [];

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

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
      const modalRef = this.bsModalService.show(FullScreenDialogWrapperComponent, {
         class: 'modal-lg full-dialog-opaque',
         animated: false,
      }).content as FullScreenDialogWrapperComponent;
      const forumDialog = modalRef.addComponent<ForumEditorDialogComponent>(
         ForumEditorDialogComponent,
         {},
         'Figyelt Fórum Hozzáadása',
      );
      if (watchedForum) {
         forumDialog.watchedForum = watchedForum;
         modalRef.headerText = 'Figyelt Fórum Szerkesztése';
      }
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
