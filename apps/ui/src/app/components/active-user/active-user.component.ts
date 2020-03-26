import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { IRecentActiveEntry } from '@app/interfaces';
import { ComponentWithUserStatus } from '@components-base/component-with-user-status';
import { UserStatusService } from '@services/user-status.service';

@Component({
   selector: 'regor-active-user',
   templateUrl: './active-user.component.html',
   styleUrls: ['./active-user.component.scss']
})
export class ActiveUserComponent extends ComponentWithUserStatus implements OnInit, OnDestroy {
   // #region Properties (1)

   @Input() public data: IRecentActiveEntry;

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
      this.userId = this.data.userId;
      super.ngOnInit();
   }

   // #endregion Public Methods (2)
}
