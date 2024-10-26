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
   template: `
      <div class="row mb-2">
         <div class="col-12">
            <div
               class="card bg-dark text-primary"
               [class.box-shadow-green-dark]="userStatus?.status === 'ALIVE'"
               [class.box-shadow-red-dark]="userStatus?.status === 'DELETED'"
            >
               <div
                  class="card-header last-checked-header d-flex flex-column flex-md-row justify-content-md-between"
               >
                  <div
                     class="data d-flex align-items-center flex-row flex-grow-1"
                     [class.text-secondary]="userStatusStreamMonitor.isActive"
                  >
                     <img
                        class="img-fluid rounded-circle avatar me-2"
                        [regorProfilePicture]="userStatus?.lastKnownNames?.userName"
                        pictureTarget="SRC"
                        [alt]="userStatus?.lastKnownNames?.displayName"
                        [class.d-none]="userStatus?.status === 'DELETED'"
                     />
                     <div class="flex-grow-1">
                        <div
                           (click)="openFiles()"
                           class="mb-0 mb-md-1 user-header"
                           [class.text-secondary]="userStatusStreamMonitor.isActive"
                        >
                           {{
                              userStatus?.customName ||
                                 userStatus?.lastKnownNames?.displayName ||
                                 user?.customName ||
                                 user?.displayName
                           }}
                           @if (userStatus?.status === 'DELETED') {
                              <fa-icon icon="skull-crossbones" class="ms-1 me-1"></fa-icon>
                           }
                           @if (userStatus?.label) {
                              <fa-icon icon="tag" [tooltip]="userStatus?.label" class="ms-1 me-1"></fa-icon>
                           }
                           @if (userStatus?.flagbot) {
                              <fa-icon icon="flag" class="ms-1 me-1"></fa-icon>
                           }
                        </div>
                        <div class="meta d-flex flex-row align-items-center justify-content-between">
                           <div>
                              <span
                                 class="secondary-info text-secondary font-weight-light"
                                 [class.d-none]="!userStatus?.lastSeen"
                              >
                                 {{ userForumActivity?.mostCommonForums?.length }} fórum
                                 @for (forum of userForumActivity?.mostCommonForums; track forum) {
                                    <span class="ms-1"
                                       ><regor-forum-glyph [forumId]="forum"></regor-forum-glyph
                                    ></span>
                                 }
                              </span>
                              <span class="secondary-info text-secondary font-weight-light ms-1"> </span>
                           </div>
                        </div>
                     </div>
                  </div>
                  <div class="data d-flex flex-row mt-1 mt-md-0 align-items-center justify-content-end">
                     <div
                        class="d-flex align-items-end align-items-md-center flex-column flex-md-row justify-content-md-end mt-1 mt-md-0"
                     >
                        <div class="ms-2 mt-1 mt-md-0 d-flex">
                           @if (showStatsButton) {
                              <regor-rounded-button
                                 class="me-1"
                                 faIcon="chess-board"
                                 (action)="displayHeatmap()"
                              ></regor-rounded-button>
                           }
                           <regor-rounded-button
                              class="me-1"
                              faIcon="images"
                              (action)="openImagesDialog()"
                           ></regor-rounded-button>
                           <regor-rounded-button faIcon="file" (action)="openFiles()"></regor-rounded-button>
                        </div>
                     </div>
                  </div>
               </div>
               @if (extraContent) {
                  <div class="card-body">
                     <ng-content></ng-content>
                  </div>
               }
            </div>
         </div>
      </div>
   `,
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
