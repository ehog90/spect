import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { UserStatusService } from '@services/user-status.service';

import { IUser } from './../../interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ProfilePictureDirective } from '../../directives/profile-picture.directive';

@Component({
   selector: 'regor-user-badge',
   template: `
      <span class="main badge rounded-pill bg-primary">
         @if (!userStatus) {
            <fa-icon [icon]="['fas', 'spinner']" animation="spin" class="lr-2 me-2"></fa-icon>
         }
         @if (!isDeleted && userStatus) {
            <img
               class="fixed img-fluid rounded-circle avatar me-1"
               [regorProfilePicture]="userName"
               pictureTarget="SRC"
               [alt]="userName"
            />
         }
         @if (userStatus) {
            <span class="truncated text-dark ps-1 pe-2"> {{ name }}</span>
         }
         @if (removeEnabled && userStatus) {
            <span class="fixed text-dark pointer" (click)="remove.emit(userStatus)">
               <fa-icon [icon]="['fas', 'trash']"></fa-icon>
            </span>
         }
      </span>
   `,
   styleUrls: ['./user-badge.component.scss'],
   standalone: true,
   imports: [FaIconComponent, ProfilePictureDirective],
})
export class UserBadgeComponent extends WithUserStatus implements OnInit {
   // #region Properties (3)

   @Output()
   public remove = new EventEmitter<IUser>();
   @Input()
   public removeEnabled = true;
   @Input()
   public userId: string;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {
      const userStatusHelperService = inject(UserStatusService);

      super(userStatusHelperService);
   }

   // #endregion Constructors (1)

   // #region Public Accessors (5)

   public get customName() {
      return this.userStatus?.customName;
   }

   public get displayName() {
      return this.userStatus?.lastKnownNames?.displayName;
   }

   public get name() {
      return this.customName ? `${this.customName} (${this.displayName})` : this.displayName;
   }

   public get userName() {
      return this.userStatus?.lastKnownNames?.userName;
   }

   // #endregion Public Accessors (5)

   // #region Public Methods (1)

   public ngOnInit(): void {
      super.ngOnInit();
   }

   // #endregion Public Methods (1)
}
