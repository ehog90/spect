import { Directive, ModelSignal, OnInit, computed, inject, model, signal } from '@angular/core';
import { createMonitorSignal, monitorSignal } from 'rxjs-stream-monitor';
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

   public userForumActivity = signal<IUserForumActivity | null>(null);
   public userStatusStreamMonitor = createMonitorSignal();
   public fetchUserForumActivity = signal(false);
   public userForumActivityStreamMonitor = createMonitorSignal();
   protected userId: ModelSignal<string> = model<string>();

   constructor(...args: unknown[]);
   public constructor() {}
   public ngOnInit(): void {
      this.userStatusHelperService.fetchedUserStatuses
         .pipe(
            filter((x) => x.userId === this.userId()),
            monitorSignal(this.userStatusStreamMonitor),
            untilDestroyed(this),
         )
         .subscribe((result) => {
            this.userStatus.set(result);
            this.userStatusStreamMonitor.update((monitor) => ({ ...monitor, isActive: false }));
         });
      this.queryUserStatus();
      if (this.fetchUserForumActivity()) {
         this.userStatusHelperService.fetchedForumActivities
            .pipe(
               filter((x) => x.userId === this.userId()),
               monitorSignal(this.userForumActivityStreamMonitor),
               untilDestroyed(this),
            )
            .subscribe((result) => {
               this.userForumActivity.set(result);
               this.userForumActivityStreamMonitor.update((monitor) => ({
                  ...monitor,
                  isActive: false,
               }));
            });
         this.queryUserForumActivity();
      }
   }

   protected queryUserStatus(): void {
      this.userStatusHelperService.statusQueryUserIds.next(this.userId());
   }
   protected queryUserForumActivity(): void {
      this.userStatusHelperService.forumActivityQueryUserIds.next(this.userId());
   }
}
