import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {find} from 'lodash';
import {TypeaheadMatch} from 'ngx-bootstrap';
import {forkJoin, of, Observable} from 'rxjs';
import {map} from 'rxjs/operators';
import {ComponentWithUserStatus} from '../../../components-base';
import {ICachedResult, IComment, IUserInfo, IUserSearch, IWatchedForum} from '../../../interfaces';
import {createMonitor, monitor} from "../../../rx-extensions";
import {BackendService, LocalPersistenceService, UserStatusService} from '../../../services';

@Component({
  selector: 'regor-user-file',
  templateUrl: './user-file.component.html',
  styleUrls: ['./user-file.component.scss']
})
export class UserFileComponent extends ComponentWithUserStatus implements OnInit, OnDestroy {
  public userData: ICachedResult<IUserInfo> | null;
  public comments: IComment[] | null = null;
  public mainStreamMonitor = createMonitor();
  public commentStreamMonitor = createMonitor();
  public currentCommentStreamMonitor = createMonitor();
  public offset = 0;
  public limit = 0;
  public hasMoreResults = false;
  public idVisible = false;
  public assocProfileTypeaheadBusy = false;
  public assocProfileTypeaheadSearch: string;
  public associatedProfiles: string[] = [];
  public commentsFromHeatmapMeta = {
    forumId: null,
    time: null
  };
  public commentsFromHeatmap: IComment[] | null = null;

  public get assocProfileDataSource(): Observable<IUserSearch[]> {
    if (this.assocProfileTypeaheadSearch) {
      return this.backendService.searchUser(this.assocProfileTypeaheadSearch)
        .pipe(
          map(x => x.result)
        );
    }
    return of([]);
  }

  constructor(
    private userStatusService: UserStatusService,
    private backendService: BackendService,
    private activatedRoute: ActivatedRoute,
    private localPersistenceService: LocalPersistenceService) {
    super(userStatusService);
    this.activatedRoute.params.subscribe(params => {
      if (params['userId']) {
        this.userId = params['userId'];
        this.init();
      }
    });
  }

  public init() {
    forkJoin(
      this.backendService.getUserInfo(this.userId),
      this.backendService.getAllWatchedForums(),
      this.backendService.getAssociatedProfilesFor(this.userId)
    ).pipe(
      monitor(this.mainStreamMonitor)
    ).subscribe(([userInfo, watchedForums, associatedProfiles]) => {
      this.userData = userInfo;
      this.associatedProfiles = associatedProfiles.associatedProfiles || [];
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

  public async selectAssociatedProfile(profile: TypeaheadMatch) {
    this.assocProfileTypeaheadSearch = '';
    if (!this.associatedProfiles.find(x => x === profile.item.userId) && this.userId !== profile.item.userId) {
      this.associatedProfiles.push(profile.item.userId);
      await this.backendService.addAssociatedProfilesFor(this.userId, profile.item.userId).toPromise();
      this.init();
    }
  }

  public async deleteAssociatedProfile(userId: string) {
    await this.backendService.removeAssociatedProfilesFor(this.userId, userId).toPromise();
    this.associatedProfiles = this.associatedProfiles.filter(x => x !== userId);
    this.init();
  }


  public changeAssocProfileTypeaheadLoading(e: boolean): void {
    this.assocProfileTypeaheadBusy = e;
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
