import { Injectable } from '@angular/core';
import { IUserNameWithId } from '@app/interfaces';
import uniqBy from 'lodash/uniqBy';
import { LocalStorage } from 'ngx-webstorage';

@Injectable({
   providedIn: 'root',
})
export class LocalPersistenceService {
   // #region Properties (2)

   private static maxUserList = 50;

   @LocalStorage()
   public lastCheckedUsers: IUserNameWithId[];

   // #endregion Properties (2)

   // #region Public Methods (2)

   public addNewLastCheckedUser(user: IUserNameWithId) {
      if (!this.lastCheckedUsers) {
         this.lastCheckedUsers = [];
      }
      this.lastCheckedUsers = this.lastCheckedUsers.filter((x) => x.userId !== user.userId);
      this.lastCheckedUsers.unshift(user);

      this.lastCheckedUsers = uniqBy(this.lastCheckedUsers, (x) => x.userId);

      if (this.lastCheckedUsers.length > LocalPersistenceService.maxUserList) {
         this.lastCheckedUsers.pop();
      }
   }

   public clearLastCheckedUsers() {
      this.lastCheckedUsers = [];
   }

   // #endregion Public Methods (2)
}
