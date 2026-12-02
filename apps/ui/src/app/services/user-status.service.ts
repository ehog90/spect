import { Injectable, inject } from '@angular/core';
import { BatchedLookup } from '@helpers/batched-lookup';
import { map } from 'rxjs/operators';

import { User, UserForumActivity } from '@app/types/user.type';
import { BackendService } from './backend.service';
import { UserDataService } from './data/user-data.service';

export type UserStatus = { userId: string; userData: User | null };

@Injectable({
   providedIn: 'root',
})
export class UserStatusService {
   private readonly backendService = inject(BackendService);
   private readonly userDataService = inject(UserDataService);

   private readonly statuses = new BatchedLookup<UserStatus>({
      fetch: (ids) =>
         this.userDataService
            .getBulkUserInfo(ids)
            .pipe(map((users) => users.map((userData) => ({ userId: userData.userId, userData })))),
      keyOf: (status) => status.userId,
      missing: (userId) => ({ userId, userData: null }),
      windowMs: 80,
      chunkSize: 50,
      concurrency: 4,
      ttlMs: 2 * 60_000,
   });

   private readonly forumActivities = new BatchedLookup<UserForumActivity>({
      fetch: (ids) => this.backendService.getBulkUserForumActivity(ids),
      keyOf: (activity) => activity.userId,
      windowMs: 80,
      chunkSize: 20,
      concurrency: 4,
      ttlMs: 60_000,
   });

   /** Emits the user's status once (cached and batched across all consumers) and completes. */
   public watchUserStatus(userId: string) {
      return this.statuses.watch(userId);
   }

   /** Emits the user's forum activity once (cached and batched across all consumers) and completes. */
   public watchUserForumActivity(userId: string) {
      return this.forumActivities.watch(userId);
   }
}
