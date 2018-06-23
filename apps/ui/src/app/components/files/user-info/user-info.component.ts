import {Component, EventEmitter, Input, OnDestroy, OnInit, Output} from '@angular/core';
import {ComponentWithUserStatus} from '../../../components-base/component-with-user-status';
import {IUserInfo} from '../../../interfaces';
import {BackendService} from '../../../services/backend.service';
import {UserStatusService} from '../../../services/user-status.service';

@Component({
  selector: 'regor-user-info',
  templateUrl: './user-info.component.html',
  styleUrls: ['./user-info.component.scss']
})
export class UserInfoComponent extends ComponentWithUserStatus implements OnInit, OnDestroy {
  @Input() public userInfo: IUserInfo;
  @Output() public headerClick = new EventEmitter();
  @Output() public getOwnCommentsClick = new EventEmitter();
  public isBusy: boolean;

  constructor(public backendService: BackendService, public userStatusService: UserStatusService) {
    super(userStatusService);
  }

  public ngOnInit(): void {
    this.userId = this.userInfo.userId;
    super.ngOnInit();
  }

  public async removeUserFromWatchList() {
    await this.backendService.deleteUser(this.userInfo.userId).toPromise();
    this.queryUserStatus();
  }

  public downloadSavedComments() {
    this.backendService.downloadFiles(this.userInfo.userId);
  }

  public async addUserToWatchList() {
    try {
      await this.backendService.addUser(this.userInfo.userId, this.userInfo.knownAs[0].userName).toPromise();
      this.queryUserStatus();
    } catch (error) {
      let errorMessage = 'Ismeretlen hiba!';
      if (error.status === 500) {
        errorMessage = 'Ez a felhasználó már a figyeltek között szerepel!';
      }
      alert(errorMessage);
    }
  }
  public async blockUser() {
    try {
      await this.backendService.addBlockedUser(this.userInfo.userId).toPromise();
      this.queryUserStatus();
    } catch (error) {
      let errorMessage = 'Ismeretlen hiba!';
      if (error.status === 500) {
        errorMessage = 'Ez a felhasználó már a blokkoltak között szerepel!';
      }
      alert(errorMessage);
    }
  }
  public async unblockUser() {
    await this.backendService.removeBlockedUser(this.userInfo.userId).toPromise();
    this.queryUserStatus();
  }

  public ngOnDestroy(): void {
    super.ngOnDestroy();
  }
}
