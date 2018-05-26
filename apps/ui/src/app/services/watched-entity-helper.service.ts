import {Injectable} from '@angular/core';
import {uniq} from 'lodash';
import {Subject} from 'rxjs';
import {bufferTime} from 'rxjs/operators';
import {IUserWatchInfo} from '../interfaces';
import {BackendService} from './backend.service';

@Injectable({
  providedIn: 'root'
})
export class WatchedEntityHelperService {
  private static readonly _userIdsQueried = new Subject<string>();
  private static readonly _resolvedUserDataComment = new Subject<IUserWatchInfo>();

  public get userIdsQueried(): Subject<string> {
    return WatchedEntityHelperService._userIdsQueried;
  }

  public get resolvedUserDataComment(): Subject<IUserWatchInfo> {
    return WatchedEntityHelperService._resolvedUserDataComment;
  }

  public async getBulkUserInfo(userIds: string[]) {
    try {
      const results = await this.backendService.getBulkUserInfo(userIds).toPromise();
      results.forEach(r => this.resolvedUserDataComment.next(r));
    } catch (e) {
    }
  }

  constructor(private backendService: BackendService) {
    this.userIdsQueried.pipe(bufferTime(80))
      .subscribe((userIds: string[]) => {
        if (userIds.length > 0) {
          const dedupedUserIds = uniq(userIds);
          this.getBulkUserInfo(dedupedUserIds);
        }
      });
  }
}
