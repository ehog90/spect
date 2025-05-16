import { Component, OnInit, computed, input, model, output } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

import { ProfilePictureDirective } from '../../directives/profile-picture.directive';
import { IUser } from '../../interfaces';

@Component({
   selector: 'regor-user-badge',
   template: `
      <span class="main badge rounded-pill bg-primary">
         @if (!userStatus()) {
            <fa-icon [icon]="['fas', 'spinner']" animation="spin" class="lr-2 me-2" />
         }
         @if (!isUserDeleted() && userStatus()) {
            <img
               class="fixed img-fluid rounded-circle avatar me-1"
               [regorProfilePicture]="userName()"
               pictureTarget="SRC"
               [alt]="userName()"
            />
         }
         @if (userStatus()) {
            <span class="truncated text-dark ps-1 pe-2"> {{ name() }}</span>
         }
         @if (removeEnabled() && userStatus()) {
            <span class="fixed text-dark pointer" (click)="remove.emit(userStatus())">
               <fa-icon [icon]="['fas', 'trash']" />
            </span>
         }
      </span>
   `,
   styleUrls: ['./user-badge.component.scss'],
   imports: [FaIconComponent, ProfilePictureDirective],
})
export class UserBadgeComponent extends WithUserStatus implements OnInit {
   public customName = computed(() => {
      return this.userStatus()?.customName;
   });
   public displayName = computed(() => {
      return this.userStatus()?.lastKnownNames?.displayName;
   });
   public name = computed(() => {
      return this.customName() ? `${this.customName()} (${this.displayName()})` : this.displayName();
   });
   public remove = output<IUser>();
   public removeEnabled = input(true);
   public userId = model.required<string>();
   public userName = computed(() => {
      return this.userStatus()?.lastKnownNames?.userName;
   });
}
