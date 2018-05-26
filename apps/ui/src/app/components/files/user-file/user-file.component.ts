import {Component} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {ICachedResult, ISavedComment, IUserInfo} from '../../../interfaces';
import {BackendService} from '../../../services/backend.service';
import {LocalPersistenceService} from '../../../services/local-persistence.service';

@Component({
  selector: 'regor-user-file',
  templateUrl: './user-file.component.html',
  styleUrls: ['./user-file.component.scss']
})
export class UserFileComponent {
  public userData: ICachedResult<IUserInfo> | null;
  public comments: ISavedComment[] | null = null;
  public isBusy = false;
  public isCommentLoadingBusy = false;
  public offset = 0;
  public limit = 0;
  public hasMoreResults = false;

  constructor(
    private backendService: BackendService,
    private activatedRoute: ActivatedRoute,
    private localPersistenceService: LocalPersistenceService) {
    this.activatedRoute.params.subscribe(params => {
      if (params['userId']) {
        this.isBusy = true;
        this.backendService.getUserInfo(params['userId']).subscribe(x => {
          this.userData = x;
          if (x.result) {
            this.localPersistenceService.addNewLastCheckedUser({
              userId: x.result.userId,
              lastSeen: x.result.lastSeen,
              lastUserName: x.result.knownAs[0].userName,
              lastDisplayName: x.result.knownAs[0].displayName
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


}
