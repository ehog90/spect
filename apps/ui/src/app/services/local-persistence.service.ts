import {Injectable} from '@angular/core';
import {uniqBy} from 'lodash';
import {LocalStorage} from 'ngx-webstorage';
import {IUserSearch} from '../interfaces';

@Injectable({
  providedIn: 'root'
})
export class LocalPersistenceService {
  @LocalStorage()
  public lastCheckedUser: IUserSearch[];

  constructor() {
  }

  public addNewLastCheckedUser(user: IUserSearch) {
    if (!this.lastCheckedUser) {
      this.lastCheckedUser = [];
    }
    this.lastCheckedUser = this.lastCheckedUser.filter(x => x.userId !== user.userId);
    this.lastCheckedUser.unshift(user);
    this.lastCheckedUser = uniqBy(this.lastCheckedUser, 'userId');
    if (this.lastCheckedUser.length > 10) {
      this.lastCheckedUser.pop();
    }
  }
}
