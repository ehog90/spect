import {Component, EventEmitter, Input, OnDestroy, OnInit, Output} from '@angular/core';
import {Subscription} from 'rxjs';
import {filter} from 'rxjs/operators';
import {IUserInfo, IWatchedEntity} from '../../../interfaces';
import {BackendService} from '../../../services/backend.service';
import {WatchedEntityHelperService} from '../../../services/watched-entity-helper.service';

@Component({
  selector: 'regor-user-info',
  templateUrl: './user-info.component.html',
  styleUrls: ['./user-info.component.scss']
})
export class UserInfoComponent implements OnInit, OnDestroy {
  @Input() public userInfo: IUserInfo;
  @Output() public headerClick = new EventEmitter();
  @Output() public getOwnCommentsClick = new EventEmitter();
  private _userDataSubscription: Subscription | null;
  public isWatched = false;
  public isBusy: boolean;
  public weIsBusy: boolean;
  public watchedEntity: IWatchedEntity | null;

  constructor(public backendService: BackendService, public watchedEntityHelperService: WatchedEntityHelperService) {
  }

  public ngOnInit(): void {
    this._userDataSubscription = this.watchedEntityHelperService
      .resolvedUserDataComment.pipe(filter(x => x.userId === this.userInfo.userId)).subscribe(x => {
      this.watchedEntity = x.watchedEntity;
      this.weIsBusy = false;
    }, () => {
      this.weIsBusy = false;
    });
    this.obtainUserWatchInfo();
  }

  private obtainUserWatchInfo() {
    this.weIsBusy = true;
    this.watchedEntity = null;
    this.watchedEntityHelperService.userIdsQueried.next(this.userInfo.userId);
  }

  public async removeUserFromWatchList() {
    await this.backendService.deleteUser(this.userInfo.userId).toPromise();
    this.obtainUserWatchInfo();
  }

  public downloadSavedComments() {
    this.backendService.downloadFiles(this.userInfo.userId);
  }

  public async addUserToWatchList() {
    try {
      await this.backendService.addUser(this.userInfo.userId, this.userInfo.knownAs[0].userName).toPromise();
      this.obtainUserWatchInfo();
    } catch (error) {
      let errorMessage = 'Ismeretlen hiba!';
      if (error.status === 500) {
        errorMessage = 'Ez a felhasználó már a figyeltek között szerepel!';
      }
      alert(errorMessage);
    }
  }

  public ngOnDestroy(): void {
    if (this._userDataSubscription) {
      this._userDataSubscription.unsubscribe();
    }
  }
}
