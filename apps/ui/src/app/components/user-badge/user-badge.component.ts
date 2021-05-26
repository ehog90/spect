import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output } from '@angular/core';

import { IUser } from './../../interfaces';

@Component({
   selector: 'regor-user-badge',
   templateUrl: './user-badge.component.html',
   styleUrls: ['./user-badge.component.scss'],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserBadgeComponent implements OnInit {
   // #region Properties (1)

   @Input()
   public user?: IUser;
   @Input()
   public removeEnabled = true;
   @Output()
   public remove = new EventEmitter<IUser>();

   public get displayName() {
      return this.user?.lastKnownNames?.displayName;
   }

   public get customName() {
      return this.user?.customName;
   }

   public get name() {
      return this.customName ? `${this.customName} (${this.displayName})` : this.displayName;
   }

   public get userName() {
      return this.user?.lastKnownNames?.userName;
   }

   public get isDeleted() {
      return this.user?.status === 'DELETED';
   }

   // #endregion Properties (1)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {}

   // #endregion Public Methods (1)
}
