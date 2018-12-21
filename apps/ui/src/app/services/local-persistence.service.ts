import { Injectable } from "@angular/core";
import { uniq, uniqBy } from "lodash";
import { LocalStorage } from "ngx-webstorage";

import { IWatchedForum } from "../interfaces";
import { ChartType } from "../types";

@Injectable({
  providedIn: "root"
})
export class LocalPersistenceService {
  private static maxUserList = 50;
  private static maxKeywords = 50;

  @LocalStorage()
  public lastCheckedUserIds: string[];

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

  public clearKeywords() {
    this.keywords = [];
  }

  public clearLastCheckedUsers() {
    this.lastCheckedUserIds = [];
  }

  public addNewHiddenForum(forum: IWatchedForum) {
    if (!this.hiddenForums) {
      this.hiddenForums = [];
    }
    this.hiddenForums.push(forum);
    this.hiddenForums = uniqBy(this.hiddenForums, (x) => x.disqusID);
  }

  public removeHiddenforum(forum: IWatchedForum) {
    this.hiddenForums = this.hiddenForums.filter(
      (x) => x.disqusID !== forum.disqusID
    );
  }

  public addNewLastCheckedUser(userId: string) {
    if (!this.lastCheckedUserIds) {
      this.lastCheckedUserIds = [];
    }
    this.lastCheckedUserIds = this.lastCheckedUserIds.filter(
      (x) => x !== userId
    );
    this.lastCheckedUserIds.unshift(userId);
    this.lastCheckedUserIds = uniq(this.lastCheckedUserIds);
    if (this.lastCheckedUserIds.length > LocalPersistenceService.maxUserList) {
      this.lastCheckedUserIds.pop();
    }
  }

  public removeKeyword(keyword: string) {
    this.keywords = this.keywords.filter((x) => x !== keyword);
  }

  public addKeyword(keyword: string) {
    if (!this.keywords) {
      this.keywords = [];
    }
    this.keywords = this.keywords.filter((x) => x !== keyword);
    this.keywords.unshift(keyword);
    this.keywords = uniq(this.keywords);
    if (this.keywords.length > LocalPersistenceService.maxKeywords) {
      this.keywords.pop();
    }
  }
}
