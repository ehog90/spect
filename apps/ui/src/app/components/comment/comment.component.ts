import {Component, EventEmitter, Input, OnDestroy, OnInit, Output} from '@angular/core';
import {Router} from '@angular/router';
import {Subscription} from 'rxjs';
import {filter} from 'rxjs/operators';
import {IComment, ILegacyMedia, IMedia, IWatchedEntity} from '../../interfaces';
import {BackendService} from '../../services/backend.service';
import {StringService} from '../../services/string.service';
import {WatchedEntityHelperService} from '../../services/watched-entity-helper.service';
import {BsModalService} from 'ngx-bootstrap';
import {MediaModalViewComponent} from '../media/media-modal-view/media-modal-view.component';

@Component({
  selector: 'regor-comment',
  templateUrl: './comment.component.html',
  styleUrls: ['./comment.component.scss']
})
export class CommentComponent implements OnInit, OnDestroy {
  private _userDataSubscription: Subscription | null;
  @Input() public comment: IComment;
  @Input() public highlights: string[] | null;
  @Input() public showActions = true;
  @Input() public pasteMaster = false;
  @Input() public pasteMatch = false;
  @Input() public similarity = 0;
  @Input() public pasteCount = 0;
  @Output() public chevronAction = new EventEmitter();
  public commentMessage: string | null;
  public watchedEntity: IWatchedEntity | null;
  public weIsBusy = true;

  constructor(public backendService: BackendService,
              private router: Router,
              private bsModalService: BsModalService,
              private watchedEntityHelperService: WatchedEntityHelperService,
              public stringService: StringService
              ) {
  }

  public isMediaSupported(media: ILegacyMedia): boolean {
    return media.disqusMediaType === '1' || media.disqusMediaType === '2' || media.disqusMediaType === '3';
  }
  public ngOnInit(): void {
    if (this.comment) {
      let highlightedMessage = this.comment.commentBody.message.formatted;
      if (this.highlights) {
        for (const highlight of this.highlights) {
          const regexToReplace = new RegExp(`${highlight}(?![^<]*?<\\/a>)`, 'gi');
          highlightedMessage = highlightedMessage.replace(regexToReplace, '<span class="highlight">$&</span>');
        }
      }
      if (this.comment.images) {
        for (const image of this.comment.images) {
          const regexToReplace = new RegExp(`<a(.*)${image.mediaInfo.resolvedUrl}(.*)</a>`, 'gi');
          highlightedMessage = highlightedMessage.replace(regexToReplace, '');
        }
      }
      if (this.comment.unsavedMedia) {
        for (const media of this.comment.unsavedMedia) {
          if (this.isMediaSupported(media)) {
            const regexToReplace = new RegExp(`<a(.*)${media.resolvedUrl}(.*)</a>`, 'gi');
            highlightedMessage = highlightedMessage.replace(regexToReplace, '');
          }
        }
        const youtubeRegex = new RegExp('<a(.*)http(s?):\\/\\/(.*)youtube\.com(.*)</a>', 'gi');
        highlightedMessage = highlightedMessage.replace(youtubeRegex, '');
      }
      this.commentMessage = highlightedMessage;

    }
    this._userDataSubscription = this.watchedEntityHelperService
      .resolvedUserDataComment.pipe(filter(x => x.userId === this.comment.commentBody.author.userId)).subscribe(x => {
        this.watchedEntity = x.watchedEntity;
        this.weIsBusy = false;
      }, () => {
        this.weIsBusy = false;
      });
    this.obtainUserWatchInfo();
  }

  public displayMedia(media: IMedia) {
    const modalRef = this.bsModalService.show(MediaModalViewComponent, {class: 'modal-lg image-dialog'}).content as MediaModalViewComponent;
    modalRef.setMedia(media, this.comment.images);
  }


  public ngOnDestroy() {
    if (this._userDataSubscription) {
      this._userDataSubscription.unsubscribe();
    }
  }

  private obtainUserWatchInfo() {
    this.weIsBusy = true;
    this.watchedEntity = null;
    this.watchedEntityHelperService.userIdsQueried.next(this.comment.commentBody.author.userId);
  }

  public openFiles() {
    this.router.navigate(['user-file', this.comment.commentBody.author.userId]);
  }
  public openImages() {
    this.router.navigate(['media-view', this.comment.commentBody.author.userId, {expand: true}]);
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
