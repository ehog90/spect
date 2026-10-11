import { Component, Input, OnInit } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { createMonitorSignal } from '@rx/stream-monitor';
import { ProfilePictureDirective } from '../../directives/profile-picture.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { RegorTooltipDirective } from '@app/overlays/tooltip.directive';

@Component({
   selector: 'regor-user-entry',
   template: `
      <div class="row mb-2">
         <div class="col-12">
            <div
               class="card bg-dark text-primary"
               [class.box-shadow-green-dark]="userStatus()?.status === 'ALIVE'"
               [class.box-shadow-red-dark]="userStatus()?.status === 'DELETED'"
            >
               <div
                  class="card-header last-checked-header d-flex flex-column flex-md-row justify-content-md-between"
               >
                  <div
                     class="data d-flex align-items-center flex-row flex-grow-1"
                     [class.text-secondary]="streamMonitor().isActive"
                  >
                     <img
                        class="img-fluid rounded-circle avatar me-2"
                        [regorProfilePicture]="userStatus()?.lastKnownNames?.userName"
                        pictureTarget="SRC"
                        [alt]="userStatus()?.lastKnownNames?.displayName"
                        [class.d-none]="userStatus()?.status === 'DELETED'"
                     />
                     <div class="flex-grow-1">
                        <div
                           class="mb-0 mb-md-1 user-header"
                           [class.text-secondary]="userStatusStreamMonitor().isActive"
                        >
                           {{ userStatus()?.customName || userStatus()?.lastKnownNames?.displayName }}
                           @if (userStatus()?.status === 'DELETED') {
                              <fa-icon icon="trash" class="me-1 me-1" />
                           }
                           @if (userStatus()?.label) {
                              <fa-icon icon="tag" [regorTooltip]="userStatus()?.label" class="me-1 me-1" />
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
