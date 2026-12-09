import { Component, Input, OnInit } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { createMonitorSignal } from '@rx/stream-monitor';
import { ProfilePictureDirective } from '../../directives/profile-picture.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { RegorTooltipDirective } from '@app/overlays/tooltip.directive';

@Component({
   selector: 'regor-user-entry',
   template: `
      <div class="flex flex-wrap -mx-3 mb-2">
         <div class="w-full px-3">
            <div
               class="card bg-dark text-primary"
               [class.box-shadow-green-dark]="userStatus()?.status === 'ALIVE'"
               [class.box-shadow-red-dark]="userStatus()?.status === 'DELETED'"
            >
               <div class="card-header last-checked-header flex flex-col md:flex-row md:justify-between">
                  <div
                     class="data flex items-center flex-row grow"
                     [class.text-secondary]="streamMonitor().isActive"
                  >
                     <img
                        class="img-fluid rounded-circle avatar mr-2"
                        [regorProfilePicture]="userStatus()?.lastKnownNames?.userName"
                        pictureTarget="SRC"
                        [alt]="userStatus()?.lastKnownNames?.displayName"
                        [class.hidden]="userStatus()?.status === 'DELETED'"
                     />
                     <div class="grow">
                        <div
                           class="mb-0 md:mb-1 user-header"
                           [class.text-secondary]="userStatusStreamMonitor().isActive"
                        >
                           {{ userStatus()?.customName || userStatus()?.lastKnownNames?.displayName }}
                           @if (userStatus()?.status === 'DELETED') {
                              <fa-icon icon="trash" class="mr-1 mr-1" />
                           }
                           @if (userStatus()?.label) {
                              <fa-icon icon="tag" [regorTooltip]="userStatus()?.label" class="mr-1 mr-1" />
                           }
                        </div>
                     </div>
                  </div>
               </div>
            </div>
         </div>
      </div>
   `,
   styleUrls: ['./user-entry.component.scss'],
   imports: [ProfilePictureDirective, FaIconComponent, RegorTooltipDirective],
})
export class UserEntryComponent extends WithUserStatus implements OnInit {
   public streamMonitor = createMonitorSignal();

   public ngOnInit() {
      super.ngOnInit();
   }
}
