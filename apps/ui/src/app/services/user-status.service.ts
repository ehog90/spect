import { Injectable } from "@angular/core";
import { chunk, uniq } from "lodash";
import { merge, Subject } from "rxjs";
import { bufferTime } from "rxjs/operators";

import { IUser, IUserForumActivity } from "../interfaces";
import { BackendService } from "./backend.service";

@Injectable({
  providedIn: "root"
})
export class UserStatusService {
  private static readonly _statusQueryUserIds = new Subject<string>();
  private static readonly _forumActivityQueryUserIds = new Subject<string>();
  private static readonly _fetchedUserStatuses = new Subject<IUser>();
  private static readonly _fetchedForumActivities = new Subject<
    IUserForumActivity
  >();
  private static chunkSize = 50;

  public get statusQueryUserIds(): Subject<string> {
    return UserStatusService._statusQueryUserIds;
  }

  public get fetchedUserStatuses(): Subject<IUser> {
    return UserStatusService._fetchedUserStatuses;
  }

  public get forumActivityQueryUserIds(): Subject<string> {
    return UserStatusService._forumActivityQueryUserIds;
  }

  public get fetchedForumActivities(): Subject<IUserForumActivity> {
    return UserStatusService._fetchedForumActivities;
  }

  public getUserStatus(userIds: string[]) {
    const chunkedUserIds = chunk(userIds, UserStatusService.chunkSize);
    const requests = merge(
      chunkedUserIds.map((x) => this.backendService.getBulkUserInfo(x))
    );
    requests.subscribe((userInfos) => {
      userInfos.forEach((userInfo) => {
        userInfo.forEach((x) => this.fetchedUserStatuses.next(x));
      });
    });

  }

  public getUserForumActivity(userIds: string[]) {
    const chunkedUserIds = chunk(userIds, UserStatusService.chunkSize);
    const requests = merge(
      chunkedUserIds.map((x) => this.backendService.getBulkUserForumActivity(x))
    );
    requests.subscribe((fas) => {
      fas.forEach((fa) => {
        fa.forEach((x) => this.fetchedForumActivities.next(x));
      });
    });
  }
  constructor(private backendService: BackendService) {
    this.statusQueryUserIds
      .pipe(bufferTime(80))
      .subscribe((userIds: string[]) => {
        if (userIds.length > 0) {
          const dedupedUserIds = uniq(userIds);
          this.getUserStatus(dedupedUserIds);
        }
      });
    this.forumActivityQueryUserIds
      .pipe(bufferTime(80))
      .subscribe((userIds: string[]) => {
        if (userIds.length > 0) {
          const dedupedUserIds = uniq(userIds);
          this.getUserForumActivity(dedupedUserIds);
        }
      });
  }
}
