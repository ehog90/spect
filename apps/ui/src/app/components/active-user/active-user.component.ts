import { Component, Input, OnInit, model, ChangeDetectionStrategy } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';

import { ProfilePictureDirective } from '../../directives/profile-picture.directive';
import { RegorTooltipDirective } from '@app/overlays/tooltip.directive';

@Component({
   selector: 'regor-active-user',
   template: `
      <div
         class="recent-active-user flex mr-1 mb-1 content-end justify-end"
         [regorProfilePicture]="userStatus()?.lastKnownNames.userName"
         pictureTarget="BG"
         [regorTooltip]="userStatus()?.lastKnownNames.displayName"
      >
         @if (badgeText) {
            <div class="counter self-end flex justify-center items-center bg-primary text-dark">
               {{ badgeText }}
            </div>
         }
      </div>
   `,
   styleUrls: ['./active-user.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [ProfilePictureDirective, RegorTooltipDirective],
})
export class ActiveUserComponent extends WithUserStatus implements OnInit {
   @Input()
   public badgeText: number | string | null;
   public userId = model.required<string>();

   public ngOnInit() {
      super.ngOnInit();
   }
}
