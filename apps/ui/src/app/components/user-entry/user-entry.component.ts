import { Component, Input, OnInit } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { createMonitor } from '@rx/stream-monitor';
import { UserStatusService } from '@services/user-status.service';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-user-entry',
   templateUrl: './user-entry.component.html',
   styleUrls: ['./user-entry.component.scss'],
})
export class UserEntryComponent extends Mixin(WithUserStatus) implements OnInit {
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
