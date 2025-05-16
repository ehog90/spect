import { Component, computed, Input } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { TooltipModule } from 'ngx-bootstrap/tooltip';

@Component({
   selector: 'regor-user-avatar',
   imports: [FaIconComponent, ProfilePictureDirective, TooltipModule],
   template: ` <div class="main">
      @if (!userStatus()) {
         <fa-icon [icon]="['fas', 'spinner']" animation="spin" class="lr-2 me-2" />
      }
      @if (!isUserDeleted() && userStatus()) {
         <img
            class="fixed img-fluid rounded-circle"
            [regorProfilePicture]="userName()"
            pictureTarget="SRC"
            [alt]="userName()"
         />
      }
   </div>`,
   styleUrl: './user-avatar.component.scss',
})
export class UserAvatarComponent extends WithUserStatus {
   @Input()
   public userId: string;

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
      return this.customName ? `${this.customName} (${this.displayName})` : this.displayName;
   });
}
