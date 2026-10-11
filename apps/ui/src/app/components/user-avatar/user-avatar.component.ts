import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { ForumColoringDirective } from '@app/directives/forum-coloring.directive';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { IVisualData } from '@app/interfaces';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

import { RegorTooltipDirective } from '@app/overlays/tooltip.directive';

@Component({
   selector: 'regor-user-avatar',
   imports: [
      FaIconComponent,
      ProfilePictureDirective,
      RegorTooltipDirective,
      ForumColoringDirective,
      CommonModule,
   ],
   template: ` <ng-template #tooltipTemplate
         ><div class="user-tooltip" regorForumColoring [visualDataInverse]="visualData()">
            {{ nameToDisplay() }}
         </div></ng-template
      >
      <div
         class="main"
         [regorTooltip]="tooltipTemplate"
         regorTooltipClass="user-tooltip-container"
         role="img"
         [attr.aria-label]="nameToDisplay()"
         [ngStyle]="avatarContainerStyles()"
      >
         @if (!userStatus()) {
            @if (userMissing()) {
               <fa-icon
                  [icon]="['fas', 'user-secret']"
                  regorForumColoring
                  [fgColor]="visualData().foregroundColor"
               />
            } @else {
               <fa-icon
                  [icon]="['fas', 'spinner']"
                  animation="spin"
                  regorForumColoring
                  [fgColor]="visualData().foregroundColor"
               />
            }
         }
         @if (!isUserDeleted() && userStatus()) {
            <img
               class="avatar-img"
               [regorProfilePicture]="userName()"
               pictureTarget="SRC"
               loading="lazy"
               [alt]="userName()"
            />
         }
      </div>`,
   styleUrl: './user-avatar.component.scss',
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserAvatarComponent extends WithUserStatus {
   public readonly visualData = input<IVisualData | null>(null);
   public readonly userMissing = computed(() => {
      const fetchedUserStatus = this.fetchedUserStatus();
      if (fetchedUserStatus) {
         return fetchedUserStatus.userData === null;
      }
      return false;
   });
   public readonly avatarContainerStyles = computed(() => {
      if (!this.visualData()) {
         return null;
      }
      return {
         border: `.12em solid ${this.visualData().foregroundColor}`,
      };
   });
   public readonly customName = computed(() => {
      return this.userStatus()?.customName;
   });
   public readonly displayName = computed(() => {
      return this.userStatus()?.lastKnownNames?.displayName;
   });
   public readonly name = computed(() => {
      return this.customName() ? `${this.customName()} (${this.displayName()})` : this.displayName();
   });
   public override readonly userId = model.required<string>();
   public readonly nameToDisplay = computed(() => {
      if (this.name()) {
         return this.name();
      }
      return `Felhasználó ID: : ${this.userId()}`;
   });
   public readonly userName = computed(() => {
      return this.userStatus()?.lastKnownNames?.userName;
   });
}
