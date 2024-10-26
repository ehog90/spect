import { Injectable, inject } from '@angular/core';
import chunk from 'lodash/chunk';
import uniq from 'lodash/uniq';
import { merge, Subject } from 'rxjs';
import { bufferTime } from 'rxjs/operators';

import { IUser, IUserForumActivity } from '../interfaces';
import { BackendService } from './backend.service';
import { UserDataService } from './data/user-data.service';

@Injectable({
   providedIn: 'root',
})
export class UserStatusService {
   private backendService = inject(BackendService);
   private userDataService = inject(UserDataService);

   // #region Properties (5)

   private chunkSize = 20;

   public readonly fetchedForumActivities = new Subject<IUserForumActivity>();
   public readonly fetchedUserStatuses = new Subject<IUser>();
   public readonly forumActivityQueryUserIds = new Subject<string>();
   public readonly statusQueryUserIds = new Subject<string>();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor() {
      this.statusQueryUserIds.pipe(bufferTime(80)).subscribe((userIds: string[]) => {
         this.getUserStatus(uniq(userIds));
      });
      this.forumActivityQueryUserIds.pipe(bufferTime(80)).subscribe((userIds: string[]) => {
         this.getUserForumActivity(uniq(userIds));
      });
   }

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public getUserForumActivity(userIds: string[]) {
      const chunkedUserIds = chunk(userIds, this.chunkSize);
      const requests = merge(chunkedUserIds.map((x) => this.backendService.getBulkUserForumActivity(x)));
      requests.subscribe((fas) => {
         fas.forEach((fa) => {
            fa.forEach((x) => this.fetchedForumActivities.next(x));
         });
      });
   }

   public getUserStatus(userIds: string[]) {
      if (userIds.length === 0) {
         return;
      }
      this.userDataService.getBulkUserInfo(userIds).subscribe((userData) => {
         userData.forEach((ud) => {
            this.fetchedUserStatuses.next(ud);
         });
      });
   }

   // #endregion Public Methods (2)
}
