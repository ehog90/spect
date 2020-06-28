import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { UserStatusService } from '@services/user-status.service';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-active-user',
   templateUrl: './active-user.component.html',
   styleUrls: ['./active-user.component.scss'],
})
export class ActiveUserComponent extends Mixin(WithUserStatus) implements OnInit, OnDestroy {
   // #region Properties (1)

   @Input()
   public badgeText: number | string | null;

   @Input()
   public userId: string;

   // #endregion Properties (1)

   // #region Constructors (1)

   constructor(userStatusHelperService: UserStatusService) {
      super(userStatusHelperService);
   }

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public ngOnDestroy() {
      super.ngOnDestroy();
   }

   public ngOnInit() {
      this.userId = this.userId;
      super.ngOnInit();
   }

   // #endregion Public Methods (2)
}
