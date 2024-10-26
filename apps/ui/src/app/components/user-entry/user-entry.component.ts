import { Component, Input, OnInit, inject } from '@angular/core';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { UserStatusService } from '@services/user-status.service';
import { createMonitor } from 'rxjs-stream-monitor';
import { ProfilePictureDirective } from '../../directives/profile-picture.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { TooltipModule } from 'ngx-bootstrap/tooltip';

@Component({
   selector: 'regor-user-entry',
   templateUrl: './user-entry.component.html',
   styleUrls: ['./user-entry.component.scss'],
   standalone: true,
   imports: [ProfilePictureDirective, FaIconComponent, TooltipModule],
})
export class UserEntryComponent extends WithUserStatus implements OnInit {
   @Input()
   public userId: string;

   public streamMonitor = createMonitor();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   constructor() {
      const userStatusHelperService = inject(UserStatusService);

      super(userStatusHelperService);
   }

   public ngOnInit() {
      super.ngOnInit();
   }
}
