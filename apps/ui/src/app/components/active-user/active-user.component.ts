import { Component, Input, OnInit } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { UserStatusService } from '@services/user-status.service';
import { ProfilePictureDirective } from '../../directives/profile-picture.directive';
import { TooltipModule } from 'ngx-bootstrap/tooltip';

@Component({
   selector: 'regor-active-user',
   templateUrl: './active-user.component.html',
   styleUrls: ['./active-user.component.scss'],
   standalone: true,
   imports: [ProfilePictureDirective, TooltipModule],
})
export class ActiveUserComponent extends WithUserStatus implements OnInit {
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

   public ngOnInit() {
      this.userId = this.userId;
      super.ngOnInit();
   }

   // #endregion Public Methods (2)
}
