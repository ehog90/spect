import { Component, Input, OnInit } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { UserStatusService } from '@services/user-status.service';
import { createMonitor } from 'rxjs-stream-monitor';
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
