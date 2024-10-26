import { Directive, OnInit, inject } from '@angular/core';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { filter } from 'rxjs/operators';

import { IUser, IUserForumActivity } from '../interfaces';
import { UserStatusService } from './../services/user-status.service';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';

@Directive()
@UntilDestroy()
export class WithUserStatus implements OnInit {
   private readonly userStatusHelperService = inject(UserStatusService);

   public userStatus: IUser | null;
   public userForumActivity: IUserForumActivity | null;
   public userStatusStreamMonitor = createMonitor();
   public fetchUserForumActivity = false;
   public userForumActivityStreamMonitor = createMonitor();

   public get isDeleted() {
      if (this.userStatus) {
         return this.userStatus.status === 'DELETED';
      }
      return false;
   }

   protected userId: string;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   public constructor() {}
   public ngOnInit(): void {
      this.userStatusHelperService.fetchedUserStatuses
         .pipe(
            filter((x) => x.userId === this.userId),
            monitor(this.userStatusStreamMonitor),
            untilDestroyed(this),
         )
         .subscribe((result) => {
            this.userStatus = result;
            this.userStatusStreamMonitor.isActive = false;
         });
      this.queryUserStatus();
      if (this.fetchUserForumActivity) {
         this.userStatusHelperService.fetchedForumActivities
            .pipe(
               filter((x) => x.userId === this.userId),
               monitor(this.userForumActivityStreamMonitor),
               untilDestroyed(this),
            )
            .subscribe((result) => {
               this.userForumActivity = result;
               this.userForumActivityStreamMonitor.isActive = false;
            });
         this.queryUserForumActivity();
      }
   }

   protected queryUserStatus(): void {
      this.userStatusHelperService.statusQueryUserIds.next(this.userId);
   }
   protected queryUserForumActivity(): void {
      this.userStatusHelperService.forumActivityQueryUserIds.next(this.userId);
   }
}
