import { Directive, ModelSignal, OnInit, computed, inject, model, signal } from '@angular/core';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';

import { createMonitorSignal, monitorSignal } from 'rxjs-stream-monitor';

import { IUser, IUserForumActivity } from '../interfaces';
import { UserStatusService } from './../services/user-status.service';
import { filter } from 'rxjs/operators';

@Directive()
@UntilDestroy()
export class WithUserStatus implements OnInit {
   private readonly userStatusService = inject(UserStatusService);

   protected userId: ModelSignal<string> = model<string>();

   public fetchUserForumActivity = signal(false);
   public fetchedUserStatus = signal<{ userId: string; userData: IUser | null } | null>(null);
   public userStatus = computed(() => this.fetchedUserStatus()?.userData);
   public isUserBlocked = computed(() => this.userStatus()?.blocked);
   public isUserDeleted = computed(() => this.userStatus()?.status === 'DELETED');
   public userForumActivity = signal<IUserForumActivity | null>(null);
   public userForumActivityMonitor = createMonitorSignal();
   public userStatusStreamMonitor = createMonitorSignal();

   constructor() {}

   public ngOnInit(): void {
      this.subscribeToUserStatus();
      if (this.fetchUserForumActivity()) {
         this.subscribeToUserForumActivity();
      }
   }

   protected queryUserForumActivity(): void {
      this.userStatusService.forumActivityQueryUserIds.next(this.userId());
   }

   protected queryUserStatus(): void {
      this.userStatusService.statusQueryUserIds.next(this.userId());
   }

   private subscribeToUserForumActivity(): void {
      this.userStatusService.fetchedForumActivities
         .pipe(
            filter((x) => x.userId === this.userId()),
            monitorSignal(this.userForumActivityMonitor),
            untilDestroyed(this),
         )
         .subscribe((result) => {
            this.userForumActivity.set(result);
            this.userForumActivityMonitor.setInactive();
         });

      this.queryUserForumActivity();
   }

   private subscribeToUserStatus(): void {
      this.userStatusService.fetchedUserStatuses
         .pipe(
            filter((x) => x.userId === this.userId()),
            monitorSignal(this.userStatusStreamMonitor),
            untilDestroyed(this),
         )
         .subscribe((result) => {
            this.fetchedUserStatus.set(result);
            this.userStatusStreamMonitor.setInactive();
         });

      this.queryUserStatus();
   }
}
