import { Component, Input, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IUserNameWithId } from '@app/interfaces';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { HeatmapDialogComponent } from '@components/heatmap/heatmap-dialog/heatmap-dialog.component';
import { MediaContainerComponent } from '@components/media/media-container/media-container.component';
import { ModalWindowService } from '@services/modal-window.service';
import { UserStatusService } from '@services/user-status.service';

import { UserFileComponent } from '../user-file/user-file.component';
import { ProfilePictureDirective } from '../../../directives/profile-picture.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { TooltipModule } from 'ngx-bootstrap/tooltip';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { RoundedButtonComponent } from '../../rounded-button/rounded-button.component';

@Component({
   selector: 'regor-user-result',
   templateUrl: './user-result.component.html',
   styleUrls: ['./user-result.component.scss'],
   standalone: true,
   imports: [
      ProfilePictureDirective,
      FaIconComponent,
      TooltipModule,
      ForumGlyphComponent,
      RoundedButtonComponent,
   ],
})
export class UserResultComponent extends WithUserStatus implements OnInit {
   private modalWindowService = inject(ModalWindowService);
   private router = inject(Router);

   // #region Properties (5)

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

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor() {
      const userStatusHelperService = inject(UserStatusService);

      super(userStatusHelperService);
   }

   // #endregion Constructors (1)

   // #region Public Methods (5)

   public displayHeatmap() {
      this.modalWindowService.showModalWindow<HeatmapDialogComponent>(
         HeatmapDialogComponent,
         { userData: this.userStatus },
         'modal-lg full-dialog-transparent',
      );
   }

   public ngOnInit() {
      this.fetchUserForumActivity = true;
      if (this.userStatus) {
         this.userId = this.userStatus?.userId;
      } else if (this.user) {
         this.userId = this.user.userId;
      }
      if (this.userId || this.allowRefresh) {
         super.ngOnInit();
      }
   }

   public openFiles() {
      this.router.navigate(['user-file', this.userStatus?.userId]);
   }

   public openImagesDialog() {
      const mediaContainer = this.modalWindowService.showModalWindow<MediaContainerComponent>(
         MediaContainerComponent,
         {
            displayedInDialog: true,
            userId: this.userStatus?.userId,
         },
         'modal-lg full-dialog-solid',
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
         'modal-lg full-dialog-solid',
      );
      userFiles.init();
   }

   // #endregion Public Methods (5)
}
