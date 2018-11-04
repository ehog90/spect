import {OnInit} from '@angular/core';
import {filter} from 'rxjs/operators';
import {IUser} from '../interfaces';
import {createMonitor, monitor} from '../rx-extensions';
import {UserStatusService} from '../services';
import {ObservableComponent} from './observable.component';

export abstract class ComponentWithUserStatus extends ObservableComponent implements OnInit {

  public userStatus: IUser | null;
  public userStatusStreamMonitor = createMonitor();

  public get isDeleted() {
    if (this.userStatus) {
      return this.userStatus.status === 'DELETED';
    }
    return false;
  }

  public get isWatched() {
    if (this.userStatus) {
      return this.userStatus.watched;
    }
    return false;
  }

  protected userId: string;

  protected constructor(private userStatusHelperService: UserStatusService) {
    super();
  }

  public ngOnInit(): void {
    this.addSubscription(this.userStatusHelperService.resolvedStatus
      .pipe(filter(x => x.userId === this.userId), monitor(this.userStatusStreamMonitor)).subscribe(result => {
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

