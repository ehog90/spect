import { Directive, ModelSignal, OnInit, computed, inject, model, signal } from '@angular/core';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';

import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';

import { User, UserForumActivity } from '@app/types/user.type';
import { UserStatusService } from './../services/user-status.service';

@Directive()
@UntilDestroy()
export class WithUserStatus implements OnInit {
   private readonly userStatusService = inject(UserStatusService);

   protected userId: ModelSignal<string> = model<string>();

   public fetchUserForumActivity = signal(false);
   public fetchedUserStatus = signal<{ userId: string; userData: User | null } | null>(null);
   public userStatus = computed(() => this.fetchedUserStatus()?.userData);
   public isUserBlocked = computed(() => this.userStatus()?.blocked);
   public isUserDeleted = computed(() => this.userStatus()?.status === 'DELETED');
   public userForumActivity = signal<UserForumActivity | null>(null);
   public userForumActivityMonitor = createMonitorSignal();
   public userStatusStreamMonitor = createMonitorSignal();

   constructor() {}

   public ngOnInit(): void {
      this.subscribeToUserStatus();
      if (this.fetchUserForumActivity()) {
         this.subscribeToUserForumActivity();
      }
   }

   private subscribeToUserForumActivity(): void {
      const userId = this.userId();
      if (!userId) return;

      this.userStatusService
         .watchUserForumActivity(userId)
         .pipe(monitorSignal(this.userForumActivityMonitor), untilDestroyed(this))
         .subscribe((result) => this.userForumActivity.set(result));
   }

   private subscribeToUserStatus(): void {
      const userId = this.userId();
      if (!userId) return;

      this.userStatusService
         .watchUserStatus(userId)
         .pipe(monitorSignal(this.userStatusStreamMonitor), untilDestroyed(this))
         .subscribe((result) => this.fetchedUserStatus.set(result));
   }
}
