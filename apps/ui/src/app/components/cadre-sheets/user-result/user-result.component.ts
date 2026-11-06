import { Component, OnInit, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { UserNameWithId } from '@app/types/user.type';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { HeatmapDialogComponent } from '@components/heatmap/heatmap-dialog/heatmap-dialog.component';
import { MediaContainerComponent } from '@components/media/media-container/media-container.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ModalWindowService } from '@services/modal-window.service';

import { ProfilePictureDirective } from '../../../directives/profile-picture.directive';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { UiIconButtonComponent } from '../../ui/icon-button/ui-icon-button.component';
import { CadreSheetComponent } from '../cadre-sheet/cadre-sheet.component';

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
               <button type="button" class="ur-name"                (click)="openCadreSheet()">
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
               <regor-ui-icon-button icon="id-card" ariaLabel="Káderlap" (click)="openCadreSheet()" />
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
   imports: [ProfilePictureDirective, FaIconComponent, ForumGlyphComponent, UiIconButtonComponent],
})
export class UserResultComponent extends WithUserStatus implements OnInit {
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly router = inject(Router);

   public readonly allowRefresh = input(false);
   public readonly extraContent = input(false);
   public readonly hideProps = input(false);
   public readonly showStatsButton = input(true);
   public readonly user = input<UserNameWithId>();

   public displayHeatmap() {
      this.modalWindowService.showModalWindow<HeatmapDialogComponent>(
         HeatmapDialogComponent,
         { userData: this.userStatus() },
         'lg',
         'Hőtérkép',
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

   public openCadreSheet() {
      this.router.navigate(['cadre-sheet',  this.userStatus()?.userId]);
   }

   public openImagesDialog() {
      const mediaContainer = this.modalWindowService.showModalWindow<MediaContainerComponent>(
         MediaContainerComponent,
         { displayedInDialog: true, userId: this.userStatus()?.userId },
         'lg',
         'Képek',
      );
      mediaContainer.displayView();
   }

   public openCadreSheetDialog() {
      this.modalWindowService.showModalWindow<CadreSheetComponent>(
         CadreSheetComponent,
         { displayedInDialog: true, userId: this.userId() },
         'side',
         'Felhasználó',
      );
   }
}
