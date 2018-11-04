import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {find} from 'lodash';
import {concat, forkJoin, merge} from 'rxjs';
import {concatMap} from "rxjs/operators";
import {ICachedResult, IComment, IUser, IUserInfo, IWatchedForum} from '../../../interfaces';
import {createMonitor, monitor} from "../../../rx-extensions";
import {BackendService, LocalPersistenceService, UserStatusService} from '../../../services';

@Component({
  selector: 'regor-user-file',
  templateUrl: './user-file.component.html',
  styleUrls: ['./user-file.component.scss']
})
export class UserFileComponent implements OnInit, OnDestroy {
  public userStatus: IUser | null;
  public userId: string;
  public userData: ICachedResult<IUserInfo> | null;
  public comments: IComment[] | null = null;
  public profilesUnderLabel: IUser[] | null = null;
  public mainStreamMonitor = createMonitor();
  public commentStreamMonitor = createMonitor();
  public currentCommentStreamMonitor = createMonitor();
  public labelStreamMonitor = createMonitor();
  public offset = 0;
  public limit = 0;
  public hasMoreResults = false;
  public idVisible = false;
  public commentsFromHeatmapMeta = {
    forumId: null,
    time: null
  };
  public commentsFromHeatmap: IComment[] | null = null;

  public get label() {
    if (this.userStatus) {
      return this.userStatus.label;
    }
    return null;
  }

  public set label(value) {
    if (this.userStatus) {
      this.userStatus.label = value;
    }
  }

  public saveLabel() {
    this.backendService.addLabelToUser(this.userStatus.userId, this.label).pipe(
      concatMap(x => this.backendService.getProfilesUnderLabel(x.label, this.userId)),
      monitor(this.labelStreamMonitor)
    ).subscribe(() => {
      this.init();
    });
  }

  public removeLabel() {
    this.backendService.removeLabelFromUser(this.userStatus.userId).pipe(
      concatMap(x => this.backendService.getProfilesUnderLabel(x.label, this.userId)),
      monitor(this.labelStreamMonitor)
    ).subscribe(() => {
      this.init();
      this.profilesUnderLabel = null;
    });
  }

  public goToFile(userId: string) {
    this.router.navigate(['user-file', userId]);
  }


  constructor(
    private router: Router,
    private userStatusService: UserStatusService,
    private backendService: BackendService,
    private activatedRoute: ActivatedRoute,
    private localPersistenceService: LocalPersistenceService) {
    this.activatedRoute.params.subscribe(params => {
      if (params['userId']) {
        this.userId = params['userId'];
        this.init();
      }
    });
  }

  public ngOnInit() {

  }

  public init() {
    forkJoin(
      this.backendService.getUserInfo(this.userId),
      this.backendService.getAllWatchedForums(),
      this.backendService.getUserData(this.userId)
    ).pipe(
      monitor(this.mainStreamMonitor)
    ).subscribe(([userInfo, watchedForums, userStatus]) => {
      this.userData = userInfo;
      this.userStatus = userStatus;
      if (this.userStatus.label) {
        this.backendService.getProfilesUnderLabel(userStatus.label, this.userId).pipe(
          monitor(this.labelStreamMonitor)
        ).subscribe(x => this.profilesUnderLabel = x);
      }
      if (this.userData.result) {
        this.userData.result.knownAs
          .forEach(ka => ka.forums.forEach(f => {
            const watchedForum = find(watchedForums, wf => wf.disqusID === f.forumId);
            if (watchedForum) {
              f.forumData = watchedForum;
            } else {
              f.forumData = {disqusID: f.forumId, name: f.forumId} as IWatchedForum;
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
      this.hasMoreResults = true;
      this.limit = 50;
      this.offset = 0;
      this.comments = null;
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
    this.backendService.getWatchedUserComments(this.userData.result.userId, this.limit, this.offset)
      .pipe(monitor(this.commentStreamMonitor))
      .subscribe(regorings => {
        this.hasMoreResults = regorings.length === this.limit;
        this.comments.push(...regorings);
      });
  }

  public incrementOffset() {
    this.offset += this.limit;
  }

  public async removeUserFromWatchList() {
    await this.backendService.unwatchUser(this.userData.result.userId).toPromise();
    this.queryUserStatus();
  }

  public downloadSavedComments() {
    this.backendService.downloadFiles(this.userData.result.userId);
  }

  public async addUserToWatchList() {
    try {
      await this.backendService.watchUser(this.userData.result.userId).toPromise();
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
      await this.backendService.blockUser(this.userData.result.userId).toPromise();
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
    await this.backendService.unblockUser(this.userData.result.userId).toPromise();
    this.queryUserStatus();
  }

  public ngOnDestroy(): void {
  }

  protected queryUserStatus(): void {
    this.userStatus = null;
    this.backendService.getUserData(this.userId).subscribe(x => this.userStatus = x);
  }

  public onHeatmapEntryClick(value: any) {
    this.commentsFromHeatmap = null;
    this.commentsFromHeatmapMeta = {time: value.time, forumId: value.forumId};
    this.backendService.getCommentsForUserAndHour(this.userId, value.time, value.forumId)
      .pipe(monitor(this.currentCommentStreamMonitor))
      .subscribe(comments => {
        this.commentsFromHeatmap = comments;
      });
  }
}
