import {OnInit} from '@angular/core';
import {filter} from 'rxjs/operators';
import {IUserStatus} from '../interfaces';
import {createMonitor, monitor} from '../rx-extensions';
import {UserStatusService} from '../services';
import {ObservableComponent} from './observable.component';

export abstract class ComponentWithUserStatus extends ObservableComponent implements OnInit {

  public userStatus: IUserStatus | null;
  public userStatusStreamMonitor = createMonitor();

  public get isDeleted() {
    if (this.userStatus && this.userStatus.userWatchInfo.watchedEntity) {
      return this.userStatus.userWatchInfo.watchedEntity.status === 'DELETED';
    }
    return false;
  }

  public get isWatched() {
    return !!(this.userStatus && this.userStatus.userWatchInfo.watchedEntity);
  }

  protected userId: string;

  protected constructor(private userStatusHelperService: UserStatusService) {
    super();
  }

  public ngOnInit(): void {
    this.addSubscription(this.userStatusHelperService.resolvedStatus
      .pipe(filter(x => x.userWatchInfo.userId === this.userId), monitor(this.userStatusStreamMonitor)).subscribe(result => {
        this.userStatus = result;
        this.userStatusStreamMonitor.isActive = false;
      }));
    this.queryUserStatus();
  }

  protected queryUserStatus(): void {
    this.userStatus = null;
    this.userStatusHelperService.userIdsQueried.next(this.userId);
  }
}

