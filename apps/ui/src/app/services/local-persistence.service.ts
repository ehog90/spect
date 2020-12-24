import { Injectable } from '@angular/core';
import { IUserNameWithId } from '@app/interfaces';
import { ChartType } from '@app/types';
import { addUniq, findFirst, remove } from '@app/utils/array';
import { from, toArray } from 'ix/iterable';
import { distinct } from 'ix/iterable/operators';
import { LocalStorage } from 'ngx-webstorage';

@Injectable({
   providedIn: 'root',
})
export class LocalPersistenceService {
   // #region Properties (7)

   private static maxKeywords = 50;
   private static maxUserList = 50;

   @LocalStorage()
   public chartHours: number;
   @LocalStorage()
   public chartResolution: number;
   @LocalStorage()
   public chartType: ChartType;
   @LocalStorage()
   public hiddenForumIds: string[];
   @LocalStorage()
   public lastCheckedUsers: IUserNameWithId[];

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {
      if (!this.chartType) {
         this.chartType = ChartType.Line;
      }
      if (!this.chartHours) {
         this.chartHours = 24;
      }
      if (!this.chartResolution) {
         this.chartResolution = 30;
      }
      if (!this.hiddenForumIds) {
         this.hiddenForumIds = [];
      }
   }

   // #endregion Constructors (1)

   // #region Public Methods (4)

   public addNewLastCheckedUser(user: IUserNameWithId) {
      if (!this.lastCheckedUsers) {
         this.lastCheckedUsers = [];
      }
      this.lastCheckedUsers = this.lastCheckedUsers.filter((x) => x.userId !== user.userId);
      this.lastCheckedUsers.unshift(user);
      this.lastCheckedUsers = from(this.lastCheckedUsers)
         .pipe(distinct({ keySelector: (x) => x.userId }))
         .pipe(toArray);
      if (this.lastCheckedUsers.length > LocalPersistenceService.maxUserList) {
         this.lastCheckedUsers.pop();
      }
   }

   public clearLastCheckedUsers() {
      this.lastCheckedUsers = [];
   }

   public isForumDisabled(forumId: string) {
      const existing = findFirst(this.hiddenForumIds, (f) => f === forumId);
      if (!existing) {
         return true;
      }
      return false;
   }

   public toggleForum(forumId: string) {
      const existing = findFirst(this.hiddenForumIds, (f) => f === forumId);
      if (!existing) {
         this.hiddenForumIds = addUniq(this.hiddenForumIds, forumId);
      } else {
         this.hiddenForumIds = remove(this.hiddenForumIds, (f) => f === forumId);
      }
   }

   // #endregion Public Methods (4)
}
