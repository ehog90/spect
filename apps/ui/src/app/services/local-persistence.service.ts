import { Injectable } from '@angular/core';
import { IUserNameWithId, IWatchedForum } from '@app/interfaces';
import { ChartType } from '@app/types';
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
   public chartType: ChartType;
   @LocalStorage()
   public hiddenForums: IWatchedForum[];
   @LocalStorage()
   public keywords: string[];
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
      if (!this.hiddenForums) {
         this.hiddenForums = [];
      }
   }

   // #endregion Constructors (1)

   // #region Public Methods (7)

   public addKeyword(keyword: string) {
      if (!this.keywords) {
         this.keywords = [];
      }
      this.keywords = this.keywords.filter((x) => x !== keyword);
      this.keywords.unshift(keyword);
      this.keywords = from(this.keywords)
         .pipe(distinct((x) => x))
         .pipe(toArray);
      if (this.keywords.length > LocalPersistenceService.maxKeywords) {
         this.keywords.pop();
      }
   }

   public addNewHiddenForum(forum: IWatchedForum) {
      if (!this.hiddenForums) {
         this.hiddenForums = [];
      }
      this.hiddenForums.push(forum);
      this.hiddenForums = from(this.hiddenForums)
         .pipe(distinct((x) => x.disqusID))
         .pipe(toArray);
   }

   public addNewLastCheckedUser(user: IUserNameWithId) {
      if (!this.lastCheckedUsers) {
         this.lastCheckedUsers = [];
      }
      this.lastCheckedUsers = this.lastCheckedUsers.filter((x) => x.userId !== user.userId);
      this.lastCheckedUsers.unshift(user);
      this.lastCheckedUsers = from(this.lastCheckedUsers)
         .pipe(distinct((x) => x.userId))
         .pipe(toArray);
      if (this.lastCheckedUsers.length > LocalPersistenceService.maxUserList) {
         this.lastCheckedUsers.pop();
      }
   }

   public clearKeywords() {
      this.keywords = [];
   }

   public clearLastCheckedUsers() {
      this.lastCheckedUsers = [];
   }

   public removeHiddenforum(forum: IWatchedForum) {
      this.hiddenForums = this.hiddenForums.filter((x) => x.disqusID !== forum.disqusID);
   }

   public removeKeyword(keyword: string) {
      this.keywords = this.keywords.filter((x) => x !== keyword);
   }

   // #endregion Public Methods (7)
}
