import { ChangeDetectionStrategy, Component, OnInit, computed, input, model, output } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

import { ProfilePictureDirective } from '../../directives/profile-picture.directive';
import { IUser } from '../../interfaces';

@Component({
   selector: 'regor-user-badge',
   template: `
      <span class="chip">
         @if (!userStatus()) {
            <fa-icon [icon]="['fas', 'spinner']" animation="spin" class="chip-spinner" />
         }
         @if (!isUserDeleted() && userStatus()) {
            <img
               class="chip-avatar"
               [regorProfilePicture]="userName()"
               pictureTarget="SRC"
               [alt]="userName()"
            />
         }
         @if (userStatus()) {
            <span class="chip-text"> {{ name() }}</span>
         }
         @if (removeEnabled() && userStatus()) {
            <button
               type="button"
               class="chip-remove"
               (click)="remove.emit(userStatus())"
               aria-label="Eltávolítás"
            >
               <fa-icon [icon]="['fas', 'trash']" />
            </button>
         }
      </span>
   `,
   styleUrls: ['./user-badge.component.scss'],
   imports: [FaIconComponent, ProfilePictureDirective],
   changeDetection: ChangeDetectionStrategy.OnPush,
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
