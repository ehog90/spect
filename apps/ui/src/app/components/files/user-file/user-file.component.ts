import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {find} from 'lodash';
import {forkJoin} from 'rxjs';
import {ComponentWithUserStatus} from '../../../components-base';
import {ICachedResult, IComment, IUserInfo} from '../../../interfaces';
import {BackendService, LocalPersistenceService, UserStatusService} from '../../../services';

@Component({
  selector: 'regor-user-file',
  templateUrl: './user-file.component.html',
  styleUrls: ['./user-file.component.scss']
})
export class UserFileComponent extends ComponentWithUserStatus implements OnInit, OnDestroy {
  public userData: ICachedResult<IUserInfo> | null;
  public comments: IComment[] | null = null;
  public isBusy = false;
  public isCommentLoadingBusy = false;
  public offset = 0;
  public limit = 0;
  public hasMoreResults = false;
  public idVisible = false;

  constructor(
    private userStatusService: UserStatusService,
    private backendService: BackendService,
    private activatedRoute: ActivatedRoute,
    private localPersistenceService: LocalPersistenceService) {
    super(userStatusService);
    this.activatedRoute.params.subscribe(params => {
      if (params['userId']) {
        this.isBusy = true;
        this.userId = params['userId'];
        forkJoin(
          this.backendService.getUserInfo(params['userId']),
          this.backendService.getWatchedForums()
        ).subscribe(([userInfo, watchedForums]) => {
          this.userData = userInfo;
          if (this.userData.result) {
            this.userData.result.knownAs
              .forEach(ka => ka.forums.forEach(f => {
                const forumName = find(watchedForums, wf => wf.entityId === f.forumId);
                if (forumName) {
                  f.forumName = forumName.name;
                } else {
                  f.forumName = f.forumId;
                }
              }));
          }
          if (userInfo.result) {
            this.localPersistenceService.addNewLastCheckedUser({
              userId: userInfo.result.userId,
              lastSeen: userInfo.result.lastSeen,
              lastUserName: userInfo.result.knownAs[0].userName,
              lastDisplayName: userInfo.result.knownAs[0].displayName
            });
          }
          this.isBusy = false;
          this.hasMoreResults = true;
          this.limit = 50;
          this.offset = 0;
          this.comments = null;
        });
      }
    });
  }

  public resetUserComments() {
    this.offset = 0;
    this.comments = [];
  }

  public getUserComments() {
    if (this.comments == null) {
      this.comments = [];
    }
    this.isCommentLoadingBusy = true;
    this.backendService.getWatchedUserComments(this.userData.result.userId, this.limit, this.offset).subscribe(regorings => {
      this.hasMoreResults = regorings.length === this.limit;
      this.comments.push(...regorings);
      this.isCommentLoadingBusy = false;
    });
  }

  public incrementOffset() {
    this.offset += this.limit;
  }

  public async removeUserFromWatchList() {
    await this.backendService.deleteUser(this.userData.result.userId).toPromise();
    this.queryUserStatus();
  }

  public downloadSavedComments() {
    this.backendService.downloadFiles(this.userData.result.userId);
  }

  public async addUserToWatchList() {
    try {
      await this.backendService.addUser(this.userData.result.userId, this.userData.result.knownAs[0].userName).toPromise();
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
      await this.backendService.addBlockedUser(this.userData.result.userId).toPromise();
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
    await this.backendService.removeBlockedUser(this.userData.result.userId).toPromise();
    this.queryUserStatus();
  }

  public ngOnDestroy(): void {
    super.ngOnDestroy();
  }
}
