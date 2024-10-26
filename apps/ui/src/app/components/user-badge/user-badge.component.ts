import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { UserStatusService } from '@services/user-status.service';

import { IUser } from './../../interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ProfilePictureDirective } from '../../directives/profile-picture.directive';

@Component({
   selector: 'regor-user-badge',
   templateUrl: './user-badge.component.html',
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
