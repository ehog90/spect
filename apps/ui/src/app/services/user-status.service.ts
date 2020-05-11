import { Injectable } from '@angular/core';
import { chunk, uniq } from 'lodash';
import { merge, Subject } from 'rxjs';
import { bufferTime } from 'rxjs/operators';

import { IUser, IUserForumActivity } from '../interfaces';
import { BackendService } from './backend.service';
import { UserDataService } from './data/user-data.service';

@Injectable({
   providedIn: 'root',
})
export class UserStatusService {
   // #region Properties (5)

   private static chunkSize = 20;

   public readonly fetchedForumActivities = new Subject<IUserForumActivity>();
   public readonly fetchedUserStatuses = new Subject<IUser>();
   public readonly forumActivityQueryUserIds = new Subject<string>();
   public readonly statusQueryUserIds = new Subject<string>();

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor(private backendService: BackendService, private userDataService: UserDataService) {
      this.statusQueryUserIds.pipe(bufferTime(80)).subscribe((userIds: string[]) => {
         if (userIds.length > 0) {
            const dedupedUserIds = uniq(userIds);
            this.getUserStatus(dedupedUserIds);
         }
      });
      this.forumActivityQueryUserIds.pipe(bufferTime(80)).subscribe((userIds: string[]) => {
         if (userIds.length > 0) {
            const dedupedUserIds = uniq(userIds);
            this.getUserForumActivity(dedupedUserIds);
         }
      });
   }

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public getUserForumActivity(userIds: string[]) {
      const chunkedUserIds = chunk(userIds, UserStatusService.chunkSize);
      const requests = merge(chunkedUserIds.map((x) => this.backendService.getBulkUserForumActivity(x)));
      requests.subscribe((fas) => {
         fas.forEach((fa) => {
            fa.forEach((x) => this.fetchedForumActivities.next(x));
         });
      });
   }

   public getUserStatus(userIds: string[]) {
      const chunkedUserIds = chunk(userIds, UserStatusService.chunkSize);
      const requests = merge(chunkedUserIds.map((x) => this.userDataService.getBulkUserInfoAsync(x)));
      requests.subscribe((userInfos) => {
         userInfos.forEach((userInfo) => {
            this.fetchedUserStatuses.next(userInfo);
         });
      });
   }

   // #endregion Public Methods (2)
}
