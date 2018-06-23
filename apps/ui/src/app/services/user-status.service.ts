import {Injectable} from '@angular/core';
import {find, uniq} from 'lodash';
import {forkJoin, merge, Subject} from 'rxjs';
import {bufferTime, map} from 'rxjs/operators';
import {IUserStatus} from '../interfaces';
import {BackendService} from './backend.service';

@Injectable({
  providedIn: 'root'
})
export class UserStatusService {
  private static readonly _userIdsQueried = new Subject<string>();
  private static readonly _resolvedStatus = new Subject<IUserStatus>();

  public get userIdsQueried(): Subject<string> {
    return UserStatusService._userIdsQueried;
  }

  public get resolvedStatus(): Subject<IUserStatus> {
    return UserStatusService._resolvedStatus;
  }


  public getUserStatus(userIds: string[]) {
    forkJoin(
      this.backendService.getBulkUserInfo(userIds),
      this.backendService.getBlockedUsers(userIds))
      .pipe(map(x => ({userInfo: x[0], blockInfo: x[1]}))).subscribe(results => {
        userIds.forEach(userId => {
          const isBlocked = !!find(results.blockInfo, x => x.userId === userId);
          const watchInfo = find(results.userInfo, x => x.userId === userId);
          this.resolvedStatus.next({blockStatus: {userId, isBlocked}, userWatchInfo: watchInfo});
        });
    });
  }
  constructor(private backendService: BackendService) {
    this.userIdsQueried.pipe(bufferTime(80))
      .subscribe((userIds: string[]) => {
        if (userIds.length > 0) {
          const dedupedUserIds = uniq(userIds);
          this.getUserStatus(dedupedUserIds);
        }
      });
  }
}
