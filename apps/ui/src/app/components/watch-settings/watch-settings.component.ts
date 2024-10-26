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
   templateUrl: './watch-settings.component.html',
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
