import { Component, Input, OnInit } from '@angular/core';
import { ComponentWithUserStatus } from '@components-base/component-with-user-status';
import { createMonitor } from '@rx/stream-monitor';
import { UserStatusService } from '@services/user-status.service';

@Component({
   selector: 'regor-user-entry',
   templateUrl: './user-entry.component.html',
   styleUrls: ['./user-entry.component.scss'],
})
export class UserEntryComponent extends ComponentWithUserStatus implements OnInit {
   @Input()
   public userId: string;

   public streamMonitor = createMonitor();

   constructor(userStatusHelperService: UserStatusService) {
      super(userStatusHelperService);
   }

   public ngOnInit() {
      super.ngOnInit();
   }
}
