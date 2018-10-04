import {Component, EventEmitter, Input, OnDestroy, OnInit, Output} from '@angular/core';
import {Router} from '@angular/router';
import {find} from 'lodash';
import {BsModalService} from 'ngx-bootstrap';
import {map} from 'rxjs/operators';
import {ComponentWithUserStatus} from '../../components-base';
import {accordionAnimations} from '../../constants';
import {IComment, ILegacyMedia, IMedia, IWatchedForum} from '../../interfaces';
import {BackendService, StringService, UserStatusService} from '../../services';
import {HeatmapDialogComponent} from '../heatmap/heatmap-dialog/heatmap-dialog.component';
import {MediaModalViewComponent} from '../media/media-modal-view/media-modal-view.component';

@Component({
  selector: 'regor-comment',
  templateUrl: './comment.component.html',
  styleUrls: ['./comment.component.scss'],
  animations: accordionAnimations(200),
})
export class CommentComponent extends ComponentWithUserStatus implements OnInit, OnDestroy {
  @Input() public comment: IComment;
  @Input() public highlights: string[] | null;
  @Input() public showActions = true;
  @Input() public pasteMaster = false;
  @Input() public pasteMatch = false;
  @Input() public similarity = 0;
  @Input() public pasteCount = 0;
  @Input() public expanded = true;
  @Output() public chevronAction = new EventEmitter();
  public commentMessage: string | null;
  public watchedForum: IWatchedForum;

  constructor(public backendService: BackendService,
              private router: Router,
              private bsModalService: BsModalService,
              userStatusHelperService: UserStatusService,
              public stringService: StringService
  ) {
    super(userStatusHelperService);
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
      this.backendService.getAllWatchedForums()
        .pipe(map(x => find(x, f => f.disqusID === this.comment.forumId)))
        .subscribe(x => this.watchedForum = x);
    }
    this.userId = this.comment.commentBody.author.userId;

    super.ngOnInit();
  }

  public displayMedia(media: IMedia) {
    const modalRef = this.bsModalService.show(MediaModalViewComponent, {class: 'modal-lg image-dialog'}).content as MediaModalViewComponent;
    modalRef.setMedia(media, this.comment.images);
  }


  public ngOnDestroy() {
    super.ngOnDestroy();
  }

  public openFiles() {
    this.router.navigate(['user-file', this.comment.commentBody.author.userId]);
  }

  public openImages() {
    this.router.navigate(['media-view', this.comment.commentBody.author.userId, {expand: true}]);
  }

  public async removeUserFromWatchList() {
    await this.backendService.deleteUser(this.comment.commentBody.author.userId).toPromise();
    this.queryUserStatus();
  }

  public async addUserToWatchList() {
    try {
      await this.backendService.addUser(this.comment.commentBody.author.userId, this.comment.commentBody.author.userName).toPromise();
      this.queryUserStatus();
    } catch (error) {
      let errorMessage = 'Ismeretlen hiba!';
      if (error.status === 500) {
        errorMessage = 'Ez a felhasználó már a figyeltek között szerepel!';
      }
      alert(errorMessage);
    }
  }

  public displayHeatmap() {
    const modalRef = this.bsModalService.show(HeatmapDialogComponent, {class: 'modal-lg'}).content as HeatmapDialogComponent;
    modalRef.userId = this.userId;
  }

  public async blockUser() {
    try {
      await this.backendService.addBlockedUser(this.userId).toPromise();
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
    await this.backendService.removeBlockedUser(this.userId).toPromise();
    this.queryUserStatus();
  }

}
