import {Injectable} from '@angular/core';
import {uniqBy} from 'lodash';
import {LocalStorage} from 'ngx-webstorage';
import {IUserSearch, IWatchedForum} from '../interfaces';
import {ChartType} from "../types";

@Injectable({
  providedIn: 'root'
})
export class LocalPersistenceService {
  @LocalStorage()
  public lastCheckedUser: IUserSearch[];

  @LocalStorage()
  public hiddenForums: IWatchedForum[];

  @LocalStorage()
  public chartType: ChartType;

  @LocalStorage()
  public chartHours: number;

  constructor() {
    if (!this.chartType) {
      this.chartType = ChartType.Line;
    }
    if (!this.chartHours) {
      this.chartHours = 24;
    }
  }

  public addNewHiddenForum(forum: IWatchedForum) {
    if (!this.hiddenForums) {
      this.hiddenForums = [];
    }
    this.hiddenForums.push(forum);
    this.hiddenForums = uniqBy(this.hiddenForums, x => x.disqusID);
  }

  public removeHiddenforum(forum: IWatchedForum) {
    this.hiddenForums = this.hiddenForums.filter(x => x.disqusID !== forum.disqusID);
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
