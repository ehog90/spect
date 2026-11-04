import { Injectable, inject } from '@angular/core';
import chunk from 'lodash/chunk';
import uniq from 'lodash/uniq';
import { merge, Subject } from 'rxjs';
import { bufferTime } from 'rxjs/operators';

import { User, UserForumActivity } from '@app/types/user.type';
import { BackendService } from './backend.service';
import { UserDataService } from './data/user-data.service';

@Injectable({
   providedIn: 'root',
})
export class UserStatusService {
   private backendService = inject(BackendService);
   private userDataService = inject(UserDataService);

   private readonly chunkSize = 20;

   public readonly fetchedForumActivities = new Subject<UserForumActivity>();
   public readonly fetchedUserStatuses = new Subject<{ userId: string; userData: User | null }>();

   constructor() {
      this.setupBufferedSubscriptions();
   }

   private setupBufferedSubscriptions(): void {
      this.createBufferedSubscription(this.statusQueryUserIds, this.getUserStatus.bind(this));
      this.createBufferedSubscription(this.forumActivityQueryUserIds, this.getUserForumActivity.bind(this));
   }

   private createBufferedSubscription(subject: Subject<string>, handler: (userIds: string[]) => void): void {
      subject.pipe(bufferTime(80)).subscribe((userIds) => handler(uniq(userIds)));
   }

   public getUserForumActivity(userIds: string[]): void {
      if (!userIds.length) return;

      merge(
         chunk(userIds, this.chunkSize).map((chunk) => this.backendService.getBulkUserForumActivity(chunk)),
      ).subscribe((forumActivities) =>
         forumActivities.forEach((activities) =>
            activities.forEach((activity) => this.fetchedForumActivities.next(activity)),
         ),
      );
   }

   public getUserStatus(userIds: string[]): void {
      if (!userIds.length) return;

      this.userDataService.getBulkUserInfo(userIds).subscribe((userData) => {
         const fetchedUserData: { userId: string; userData: User | null }[] = userIds.map((userId) => ({
            userId,
            userData: userData.find((ud) => ud.userId === userId) ?? null,
         }));
         const missingUserIds = userIds.filter((id) => !fetchedUserData.find((ud) => ud.userId === id));

         if (missingUserIds.length) {
            console.warn('Missing users from the database', missingUserIds);
         }

         fetchedUserData.forEach((user) =>
            this.fetchedUserStatuses.next({ userId: user.userId, userData: user.userData }),
         );
      });
   }

   public readonly statusQueryUserIds = new Subject<string>();
   public readonly forumActivityQueryUserIds = new Subject<string>();
}
