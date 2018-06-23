import {OnDestroy, OnInit} from '@angular/core';
import {Subscription} from 'rxjs';
import {filter} from 'rxjs/operators';
import {IUserStatus} from '../interfaces';
import {UserStatusService} from '../services/user-status.service';

export abstract class ComponentWithUserStatus implements OnInit, OnDestroy {

  private _userStatusSubscription: Subscription | null;
  public userStatus: IUserStatus | null;
  public userStatusBusy = false;
  protected userId: string;

  constructor(private userStatusHelperService: UserStatusService) {
  }

  public ngOnDestroy(): void {
    if (this._userStatusSubscription) {
      this._userStatusSubscription.unsubscribe();
    }
  }

  public ngOnInit(): void {
    this._userStatusSubscription = this.userStatusHelperService.resolvedStatus.pipe(filter(x => x.userWatchInfo.userId === this.userId)).subscribe(result => {
      this.userStatus = result;
      this.userStatusBusy = false;
    });
    this.queryUserStatus();
  }

  protected queryUserStatus(): void {
    this.userStatus = null;
    this.userStatusBusy = true;
    this.userStatusHelperService.userIdsQueried.next(this.userId);
  }
}

