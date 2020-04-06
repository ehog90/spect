import { Component, OnInit } from '@angular/core';
import { IUser, IWatchedForum, IWatchRule } from '@app/interfaces';
import { ForumEditorDialogComponent } from '@components/forum-editor-dialog/forum-editor-dialog.component';
import { FullScreenDialogWrapperComponent } from '@components/full-screen-dialog-wrapper/full-screen-dialog-wrapper';
import { WatchRuleComponent } from '@components/watch-rule/watch-rule.component';
import { createMonitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { GlyphService } from '@services/glyph.service';
import { ModalWindowService } from '@services/modal-window.service';
import { BsModalService } from 'ngx-bootstrap/modal';
import { flatMap, take } from 'rxjs/operators';

@Component({
   selector: 'regor-watch-settings',
   templateUrl: './watch-settings.component.html',
   styleUrls: ['./watch-settings.component.scss']
})
export class WatchSettingsComponent implements OnInit {
   // #region Properties (4)

   public allUsers: IUser[] = [];
   public streamMonitor = createMonitor();
   public watchRules: IWatchRule[] = [];
   public watchedForums: IWatchedForum[] = [];

   // #endregion Properties (4)

   // #region Constructors (1)
   constructor(
      private backendService: BackendService,
      private userDataService: UserDataService,
      private modalWindowService: ModalWindowService,
      private bsModalService: BsModalService,
      public glyphService: GlyphService,
      private essentialDataService: EssentialDataService
   ) {}

   // #endregion Constructors (1)

   // #region Public Methods (12)

   public activateForum(id: string) {
      this.backendService.activateWatchedForum(id).subscribe(
         () => {
            this.getAllForums();
         },
         _ => {}
      );
   }

   public addWatchRule() {
      const watchRuleCmp = this.modalWindowService.showModalWindow<WatchRuleComponent>(
         WatchRuleComponent,
         {},
         'modal-lg full-dialog-opaque'
      );
      watchRuleCmp.savedSubject.subscribe(() => this.getWatchRules());
   }

   public deactivateForum(id: string) {
      this.backendService.deactivateWatchedForum(id).subscribe(
         () => {
            this.getAllForums();
         },
         _ => {}
      );
   }

   public deleteWatchRule(watchRule: IWatchRule) {
      if (confirm('Biztos?')) {
         this.backendService.deleteWatchRule(watchRule.slug).subscribe(() => this.getWatchRules());
      }
   }

   public editForum(watchedForum: IWatchedForum | null = null) {
      const modalRef = this.bsModalService.show(FullScreenDialogWrapperComponent, {
         class: 'modal-lg full-dialog-opaque',
         animated: false
      }).content as FullScreenDialogWrapperComponent;
      const forumDialog = modalRef.addComponent<ForumEditorDialogComponent>(
         ForumEditorDialogComponent,
         {},
         'Figyelt Fórum Hozzáadása'
      );
      if (watchedForum) {
         forumDialog.watchedForum = watchedForum;
         modalRef.headerText = 'Figyelt Fórum Szerkesztése';
      }
      forumDialog.save
         .pipe(
            take(1),
            flatMap((x: any) => this.backendService.putWatchedForum(x))
         )
         .subscribe(() => {
            this.getAllForums();
         });
   }

   public editWatchRule(watchRule: IWatchRule) {
      const modalRef = this.bsModalService.show(FullScreenDialogWrapperComponent, {
         class: 'modal-lg full-dialog-opaque-light',
         animated: false
      }).content as FullScreenDialogWrapperComponent;
      const watchRuleCmp = modalRef.addComponent<WatchRuleComponent>(WatchRuleComponent, {
         isInEditMode: true,
         name: watchRule.name,
         matchKeywords: watchRule.matchRules,
         ignoredKeywords: watchRule.ignoreRules,
         saveComments: watchRule.saveComments
      });
      watchRuleCmp.isInEditMode = true;
      watchRuleCmp.name = watchRule.name;
      watchRuleCmp.matchKeywords = watchRule.matchRules;
      watchRuleCmp.ignoredKeywords = watchRule.ignoreRules;
      watchRuleCmp.saveComments = watchRule.saveComments;
      watchRuleCmp.savedSubject.subscribe(() => this.getWatchRules());
   }

   public getAllForums() {
      this.essentialDataService.getEssentialData().subscribe(f => (this.watchedForums = f.watchedForums));
   }

   public getAllUsers() {
      this.userDataService.getWatchedUsers().subscribe(users => (this.allUsers = users));
   }

   public getWatchRules() {
      this.backendService.getWatchRules().subscribe(wr => (this.watchRules = wr));
   }

   public ngOnInit() {
      this.getAllUsers();
      this.getAllForums();
      this.getWatchRules();
   }

   public removeForum(id: string) {
      if (!confirm(`Biztosan törlöd ezt: ${id}?`)) {
         return;
      }
      this.backendService.deleteWatchedForum(id).subscribe(
         () => {
            this.getAllForums();
         },
         _ => {}
      );
   }
   public removeUser(id: string) {
      this.userDataService.unwatchUser(id).subscribe(
         x => {
            this.getAllUsers();
         },
         _ => {}
      );
   }

   // #endregion Public Methods (12)
}
