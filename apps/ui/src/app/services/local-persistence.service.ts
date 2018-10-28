import {Injectable} from '@angular/core';
import {uniq, uniqBy} from 'lodash';
import {LocalStorage} from 'ngx-webstorage';
import {IUserSearch, IWatchedForum} from '../interfaces';
import {ChartType} from "../types";

@Injectable({
  providedIn: 'root'
})
export class LocalPersistenceService {

  private static maxUserList = 10;
  private static maxKeywords = 50;

  @LocalStorage()
  public lastCheckedUser: IUserSearch[];

  @LocalStorage()
  public keywords: string[];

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
    if (this.lastCheckedUser.length > LocalPersistenceService.maxUserList) {
      this.lastCheckedUser.pop();
    }
  }

  public removeKeyword(keyword: string) {
    this.keywords = this.keywords.filter(x => x !== keyword);
  }

  public addKeyword(keyword: string) {
    if (!this.keywords) {
      this.keywords = [];
    }
    this.keywords = this.keywords.filter(x => x !== keyword);
    this.keywords.unshift(keyword);
    this.keywords = uniq(this.keywords);
    if (this.keywords.length > LocalPersistenceService.maxKeywords) {
      this.keywords.pop();
    }
  }
}
