import {Component, Input, OnDestroy, OnInit, ReflectiveInjector} from '@angular/core';
import {ISavedComment, IWatchedEntity} from '../interfaces';
import {EntityService} from '../entity.service';
import {forumHasGlyph} from '../constants/glyph-helper';
import {Router} from '@angular/router';
import {Subject} from 'rxjs/Subject';
import {StaticInjector} from '@angular/core/src/di/injector';
import {CommentHelperService} from '../services/comment-helper.service';
import {Subscription} from 'rxjs/Subscription';
import {HttpErrorResponse} from '@angular/common/http';
import {BackendService} from '../services/backend.service';

@Component({
  selector: 'regor-comment',
  templateUrl: './comment.component.html',
  styleUrls: ['./comment.component.scss']
})
export class CommentComponent implements OnInit, OnDestroy {
  private _userDataSubscription: Subscription | null;
  @Input() comment: ISavedComment;
  public forumHasGlyph = forumHasGlyph;
  @Input() public highlights: string[] | null;
  public commentMessage: string | null;
  public watchedEntity: IWatchedEntity | null;
  public weIsBusy = true;

  constructor(public backendService: BackendService, private router: Router, private commentHelperService: CommentHelperService) {
  }

  public ngOnInit(): void {
    if (this.comment) {
      if (this.highlights) {
        let highlightedMessage = this.comment.commentBody.message.formatted;
        for (const highlight of this.highlights) {
          const regexToReplace = new RegExp(`${highlight}(?![^<]*?<\\/a>)`, 'gi');
          highlightedMessage = highlightedMessage.replace(regexToReplace, '<span class="highlight">$&</span>');
        }
        this.commentMessage = highlightedMessage;
      } else {
        this.commentMessage = this.comment.commentBody.message.formatted;
      }
    }
    this._userDataSubscription = this.commentHelperService.resolvedUserDataComment.filter(x => x.userId === this.comment.commentBody.author.userId).subscribe(x => {
      this.watchedEntity = x.watchedEntity;
      this.weIsBusy = false;
    }, () => {
      this.weIsBusy = false;
    });
    this.obtainUserWatchInfo();
  }

  public ngOnDestroy() {
    if (this._userDataSubscription) {
      this._userDataSubscription.unsubscribe();
    }
  }

  private obtainUserWatchInfo() {
    this.weIsBusy = true;
    this.watchedEntity = null;
    this.commentHelperService.commentsLoadedSubject.next(this.comment);
  }

  public openFiles() {
    this.router.navigate(['user-file', this.comment.commentBody.author.userId]);
  }

  public async removeUserFromWatchList() {
    await this.backendService.deleteUser(this.comment.commentBody.author.userId).toPromise();
    this.obtainUserWatchInfo();
  }

  public async addUserToWatchList() {
    try {
      await this.backendService.addUser(this.comment.commentBody.author.userId, this.comment.commentBody.author.userName).toPromise();
      this.obtainUserWatchInfo();
    } catch (error) {
      let errorMessage = 'Ismeretlen hiba!';
      if (error.status === 500) {
        errorMessage = 'Ez a felhasználó már a figyeltek között szerepel!';
      }
      alert(errorMessage);
    }
  }

}
