import { ChangeDetectionStrategy, Component, OnInit, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { IUserNameWithId } from '@app/interfaces';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { HeatmapDialogComponent } from '@components/heatmap/heatmap-dialog/heatmap-dialog.component';
import { MediaContainerComponent } from '@components/media/media-container/media-container.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ModalWindowService } from '@services/modal-window.service';

import { ProfilePictureDirective } from '../../../directives/profile-picture.directive';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { UiIconButtonComponent } from '../../ui/icon-button/ui-icon-button.component';
import { UserFileComponent } from '../user-file/user-file.component';

@Component({
   selector: 'regor-user-result',
   template: `
      <article
         class="ur-card"
         [class.ur-alive]="userStatus()?.status === 'ALIVE'"
         [class.ur-deleted]="isUserDeleted()"
      >
         <div class="ur-main" [class.ur-loading]="userStatusStreamMonitor().isActive">
            @if (!isUserDeleted()) {
               <img
                  class="ur-avatar"
                  [regorProfilePicture]="userStatus()?.lastKnownNames?.userName"
                  pictureTarget="SRC"
                  [alt]="userStatus()?.lastKnownNames?.displayName"
               />
            }
            <div class="ur-texts">
               <button type="button" class="ur-name" (click)="openFiles()">
                  {{
                     userStatus()?.customName ||
                        userStatus()?.lastKnownNames?.displayName ||
                        user()?.customName ||
                        user()?.displayName
                  }}
                  @if (isUserDeleted()) {
                     <fa-icon icon="skull-crossbones" />
                  }
                  @if (userStatus()?.label; as label) {
                     <fa-icon icon="tag" [title]="label" />
                  }
                  @if (userStatus()?.flagbot) {
                     <fa-icon icon="flag" />
                  }
               </button>
               @if (userStatus()?.lastSeen) {
                  <span class="ur-meta">
                     {{ userForumActivity()?.mostCommonForums?.length }} fórum
                     @for (forum of userForumActivity()?.mostCommonForums; track forum) {
                        <regor-forum-glyph [forumId]="forum" />
                     }
                  </span>
               }
            </div>
            <div class="ur-actions">
               @if (showStatsButton()) {
                  <regor-ui-icon-button icon="chess-board" ariaLabel="Hőtérkép" (click)="displayHeatmap()" />
               }
               <regor-ui-icon-button icon="images" ariaLabel="Képek" (click)="openImagesDialog()" />
               <regor-ui-icon-button icon="file" ariaLabel="Akta" (click)="openFiles()" />
            </div>
         </div>
         @if (extraContent()) {
            <div class="ur-extra">
               <ng-content />
            </div>
         }
      </article>
   `,
   styleUrl: './user-result.component.scss',
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [ProfilePictureDirective, FaIconComponent, ForumGlyphComponent, UiIconButtonComponent],
})
export class UserResultComponent extends WithUserStatus implements OnInit {
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly router = inject(Router);

   public readonly allowRefresh = input(false);
   public readonly extraContent = input(false);
   public readonly hideProps = input(false);
   public readonly showStatsButton = input(true);
   public readonly user = input<IUserNameWithId>();

   public displayHeatmap() {
      this.modalWindowService.showModalWindow<HeatmapDialogComponent>(
         HeatmapDialogComponent,
         { userData: this.userStatus() },
         'modal-lg full-dialog-transparent',
      );
   }

   public override ngOnInit() {
      this.fetchUserForumActivity.set(true);
      const userId = this.user()?.userId;
      if (userId) {
         this.userId.set(userId);
      }
      super.ngOnInit();
   }

   public openFiles() {
      this.router.navigate(['user-file', this.userStatus()?.userId]);
   }

   public openImagesDialog() {
      const mediaContainer = this.modalWindowService.showModalWindow<MediaContainerComponent>(
         MediaContainerComponent,
         { displayedInDialog: true, userId: this.userStatus()?.userId },
         'modal-lg full-dialog-solid',
      );
      mediaContainer.displayView();
   }

   public openUserFileDialog() {
      this.modalWindowService.showModalWindow<UserFileComponent>(
         UserFileComponent,
         { displayedInDialog: true, userId: this.userId() },
         'modal-lg full-dialog-solid',
      );
   }
}
