import { Component, Input, OnInit, inject } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { UserStatusService } from '@services/user-status.service';
import { ProfilePictureDirective } from '../../directives/profile-picture.directive';
import { TooltipModule } from 'ngx-bootstrap/tooltip';

@Component({
   selector: 'regor-active-user',
   template: `
      <div
         class="recent-active-user d-flex me-1 mb-1 align-content-end justify-content-end"
         [regorProfilePicture]="userStatus?.lastKnownNames.userName"
         pictureTarget="BG"
         [tooltip]="userStatus?.lastKnownNames.displayName"
      >
         @if (badgeText) {
            <div
               class="counter align-self-end d-flex justify-content-center align-items-center bg-primary text-dark"
            >
               {{ badgeText }}
            </div>
         }
      </div>
   `,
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

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (1)

   // #region Constructors (1)

   constructor() {
      const userStatusHelperService = inject(UserStatusService);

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
