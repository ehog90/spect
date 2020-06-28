import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IUser, IUserNameWithId } from '@app/interfaces';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { HeatmapDialogComponent } from '@components/heatmap/heatmap-dialog/heatmap-dialog.component';
import { LastByUserComponent } from '@components/last-by-user/last-by-user.component';
import { MediaContainerComponent } from '@components/media/media-container/media-container.component';
import { GlyphService } from '@services/glyph.service';
import { ModalWindowService } from '@services/modal-window.service';
import { UserStatusService } from '@services/user-status.service';
import { Mixin } from 'ts-mixer';

import { UserFileComponent } from '../user-file/user-file.component';

@Component({
   selector: 'regor-user-result',
   templateUrl: './user-result.component.html',
   styleUrls: ['./user-result.component.scss'],
})
export class UserResultComponent extends Mixin(WithUserStatus) implements OnInit, OnDestroy {
   // #region Properties (7)

   @Input()
   public allowRefresh = false;
   @Input()
   public extraContent = false;
   @Input()
   public hideProps = false;
   @Input()
   public showStatsButton = true;
   @Input()
   public user: IUserNameWithId;
   @Input()
   public userStatus: IUser;

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor(
      userStatusHelperService: UserStatusService,
      private modalWindowService: ModalWindowService,
      public glyphService: GlyphService,
      private router: Router
   ) {
      super(userStatusHelperService);
   }

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get forumsWithGlyphs(): string[] {
      if (this.userForumActivity) {
         return this.userForumActivity.mostCommonForums.filter((x) => this.glyphService.forumHasGlyph(x));
      }
      return [];
   }

   // #endregion Public Accessors (1)

   // #region Public Methods (6)

   public displayHeatmap() {
      this.modalWindowService.showModalWindow<HeatmapDialogComponent>(
         HeatmapDialogComponent,
         { userData: this.userStatus },
         'modal-lg full-dialog-transparent'
      );
   }

   public ngOnDestroy() {
      super.ngOnDestroy();
   }

   public ngOnInit() {
      this.fetchUserForumActivity = true;
      if (this.userStatus) {
         this.userId = this.userStatus.userId;
      } else if (this.user) {
         this.userId = this.user.userId;
      }
      if (this.userId || this.allowRefresh) {
         super.ngOnInit();
      }
   }

   public openFiles() {
      this.router.navigate(['user-file', this.userStatus.userId]);
   }

   public openImagesDialog() {
      const mediaContainer = this.modalWindowService.showModalWindow<MediaContainerComponent>(
         MediaContainerComponent,
         {
            displayedInDialog: true,
            userId: this.userStatus.userId,
         },
         'modal-lg full-dialog-solid'
      );
      mediaContainer.displayView();
   }

   public openUserFileDialog() {
      const userFiles = this.modalWindowService.showModalWindow<UserFileComponent>(
         UserFileComponent,
         {
            displayedInDialog: true,
            userId: this.userId,
         },
         'modal-lg full-dialog-solid'
      );
      userFiles.init();
   }

   public displayHistory() {
      const lastByUserComponent = this.modalWindowService.showModalWindow<LastByUserComponent>(
         LastByUserComponent,
         { userId: this.userStatus.userId },
         'modal-lg full-dialog-solid',
         'Felhasználó legutóbbi kommentjei'
      );
   }

   // #endregion Public Methods (6)
}
