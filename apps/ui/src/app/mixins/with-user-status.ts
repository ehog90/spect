import { Directive, OnInit, computed, inject, signal } from '@angular/core';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { filter } from 'rxjs/operators';

import { IUser, IUserForumActivity } from '../interfaces';
import { UserStatusService } from './../services/user-status.service';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';

@Directive()
@UntilDestroy()
export class WithUserStatus implements OnInit {
   private readonly userStatusHelperService = inject(UserStatusService);

   public userStatus = signal<IUser | null>(null);
   public isUserDeleted = computed(() => this.userStatus()?.status === 'DELETED');
   public isUserBlocked = computed(() => this.userStatus()?.blocked);

   public userForumActivity: IUserForumActivity | null;
   public userStatusStreamMonitor = createMonitor();
   public fetchUserForumActivity = false;
   public userForumActivityStreamMonitor = createMonitor();

   protected userId: string; /** Inserted by Angular inject() migration for backwards compatibility */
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
            this.userStatus.set(result);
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
