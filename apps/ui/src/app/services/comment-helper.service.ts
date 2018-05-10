import {Injectable} from '@angular/core';
import {Subject} from 'rxjs/Subject';
import {ISavedComment, IUserWatchInfo} from '../interfaces';
import 'rxjs/add/operator/bufferTime';
import {uniqBy} from 'lodash';
import {BackendService} from './backend.service';

@Injectable({
  providedIn: 'root'
})
export class CommentHelperService {
  private static readonly _commentsLoadedSubject = new Subject<ISavedComment>();
  private static readonly _resolvedUserDataComment = new Subject<IUserWatchInfo>();

  public get commentsLoadedSubject(): Subject<ISavedComment> {
    return CommentHelperService._commentsLoadedSubject;
  }

  public get resolvedUserDataComment(): Subject<IUserWatchInfo> {
    return CommentHelperService._resolvedUserDataComment;
  }

  public async getBulkUserInfo(userIds: string[]) {
    try {
      const results = await this.backendService.getBulkUserInfo(userIds).toPromise();
      results.forEach(r => this.resolvedUserDataComment.next(r));
    } catch (e) {
    }
  }
  constructor(private backendService: BackendService) {
    this.commentsLoadedSubject.bufferTime(80).subscribe((comments: ISavedComment[]) => {
      if (comments.length > 0) {
        const dedupedUserIds = uniqBy(comments, x => x.commentBody.author.userId).map(x => x.commentBody.author.userId);
        this.getBulkUserInfo(dedupedUserIds);
      }
    });
  }
}
