import { Component, computed, input, model } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { TooltipModule } from 'ngx-bootstrap/tooltip';
import { IVisualData } from '@app/interfaces';
import { ForumColoringDirective } from '@app/directives/forum-coloring.directive';
import { CommonModule } from '@angular/common';

@Component({
   selector: 'regor-user-avatar',
   imports: [FaIconComponent, ProfilePictureDirective, TooltipModule, ForumColoringDirective, CommonModule],
   template: ` <ng-template #tooltipTemplate
         ><div class="user-tooltip" regorForumColoring [visualDataInverse]="visualData()">
            {{ name() }}
         </div></ng-template
      >
      <div
         class="main cursor-pointer"
         [tooltipHtml]="tooltipTemplate"
         containerClass="user-tooltip-container"
         role="button"
      >
         @if (!userStatus()) {
            <fa-icon [icon]="['fas', 'spinner']" animation="spin" class="lr-2 me-2" />
         }
         @if (!isUserDeleted() && userStatus()) {
            <img
               [ngStyle]="avatarStyles()"
               class="fixed img-fluid rounded-circle"
               [regorProfilePicture]="userName()"
               pictureTarget="SRC"
               loading="lazy"
               [alt]="userName()"
            />
         }
      </div>`,
   styleUrl: './user-avatar.component.scss',
})
export class UserAvatarComponent extends WithUserStatus {
   public userId = model.required<string>();
   public visualData = input<IVisualData | null>(null);

   public avatarStyles = computed(() => {
      if (!this.visualData()) {
         return null;
      }
      return {
         border: `.12em solid ${this.visualData().foregroundColor}`,
      };
   });

   public userName = computed(() => {
      return this.userStatus()?.lastKnownNames?.userName;
   });
   public customName = computed(() => {
      return this.userStatus()?.customName;
   });
   public displayName = computed(() => {
      return this.userStatus()?.lastKnownNames?.displayName;
   });
   public name = computed(() => {
      return this.customName() ? `${this.customName()} (${this.displayName()})` : this.displayName();
   });
}
