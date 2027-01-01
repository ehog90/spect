import { Directive, ModelSignal, OnInit, computed, inject, model, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { distinctUntilChanged, of, startWith, switchMap } from 'rxjs';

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

   constructor() {
      // Follows `userId`: a component reused for another user (a comment card shown for a newly selected comment)
      // shows the new user, not the one it was created with. `this.userId` is read lazily: subclasses redeclare it
      // as their own field, which is only assigned after this constructor ran.
      toObservable(computed(() => this.userId()))
         .pipe(
            distinctUntilChanged(),
            switchMap((userId) =>
               userId
                  ? this.userStatusService
                       .watchUserStatus(userId)
                       .pipe(monitorSignal(this.userStatusStreamMonitor), startWith(null))
                  : of(null),
            ),
            takeUntilDestroyed(),
         )
         .subscribe((result) => this.fetchedUserStatus.set(result));
   }

   public ngOnInit(): void {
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
}
