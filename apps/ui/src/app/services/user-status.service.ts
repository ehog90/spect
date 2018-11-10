import {Injectable} from '@angular/core';
import {uniq} from 'lodash';
import {chunk} from 'lodash';
import {concat, merge, Subject} from 'rxjs';
import {bufferTime} from 'rxjs/operators';
import {IUser} from '../interfaces';
import {BackendService} from './backend.service';

@Injectable({
  providedIn: 'root'
})
export class UserStatusService {
  private static readonly _userIdsQueried = new Subject<string>();
  private static readonly _resolvedStatus = new Subject<IUser>();

  public get userIdsQueried(): Subject<string> {
    return UserStatusService._userIdsQueried;
  }

  public get resolvedStatus(): Subject<IUser> {
    return UserStatusService._resolvedStatus;
  }


  public getUserStatus(userIds: string[]) {
    const chunkedUserIds = chunk(userIds, 10);
    const requests = merge(chunkedUserIds.map(x => this.backendService.getBulkUserInfo(x)));
    requests.subscribe(userInfos => {
      userInfos.forEach(userInfo => {
        userInfo.forEach(x => this.resolvedStatus.next(x));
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
