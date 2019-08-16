import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { Router } from '@angular/router';
import { IComment, ILegacyMedia, IMedia, IWatchedForum } from '@app/interfaces';
import { ComponentWithUserStatus } from '@components-base/component-with-user-status';
import { accordionAnimations } from '@constants/animations';
import { maybe } from '@maybe/maybe';
import { monitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { GlyphService } from '@services/glyph.service';
import { StringService } from '@services/string.service';
import { UserManagementService } from '@services/user-management.service';
import { UserStatusService } from '@services/user-status.service';
import { find } from 'lodash';
import { BsModalService } from 'ngx-bootstrap';
import { map } from 'rxjs/operators';

import { UserFileComponent } from '../files/user-file/user-file.component';
import { FullScreenDialogWrapperComponent } from '../full-screen-dialog-wrapper/full-screen-dialog-wrapper';
import { HeatmapDialogComponent } from '../heatmap/heatmap-dialog/heatmap-dialog.component';
import { MediaContainerComponent } from '../media/media-container/media-container.component';
import { MediaModalViewComponent } from '../media/media-modal-view/media-modal-view.component';

@Component({
  selector: 'regor-comment',
  templateUrl: './comment.component.html',
  styleUrls: ['./comment.component.scss'],
  animations: accordionAnimations(200)
})
export class CommentComponent extends ComponentWithUserStatus
  implements OnInit, OnDestroy {
  // #region Properties (12)

  @Input() public comment: IComment;
  @Input() public expanded = true;
  @Input() public highlights: Array<string> | null;
  @Input() public pasteCount = 0;
  @Input() public pasteMaster = false;
  @Input() public pasteMatch = false;
  @Input() public showActions = true;
  @Input() public similarity = 0;
  @Output() public chevronAction = new EventEmitter();

  public commentMessage: string | null;
  public customNameDisplayed = true;
  public watchedForum: IWatchedForum;

  // #endregion Properties (12)

  // #region Constructors (1)

  constructor(
    public backendService: BackendService,
    private essentialDataService: EssentialDataService,
    private router: Router,
    public glyphService: GlyphService,
    private bsModalService: BsModalService,
    private userManagementService: UserManagementService,
    userStatusHelperService: UserStatusService,
    public stringService: StringService
  ) {
    super(userStatusHelperService);
  }

  // #endregion Constructors (1)

  // #region Public Methods (12)

  public addUserToWatchList() {
    this.userManagementService
      .addUserToWatchList(this.comment.commentBody.author.userId)
      .pipe(monitor(this.userStatusStreamMonitor))
      .subscribe((_) => {
        this.queryUserStatus();
      });
  }

  public blockUser(): void {
    this.userManagementService
      .blockUser(this.userId)
      .pipe(monitor(this.userStatusStreamMonitor))
      .subscribe((_) => {
        this.queryUserStatus();
      });
  }

  public displayChronology() {
    this.router.navigate(['thread-viewer'], {
      queryParams: { threadId: this.comment.threadBody.threadId }
    });
  }

  public displayHeatmap() {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: 'modal-lg full-dialog-transparent',
        animated: false
      }
    ).content as FullScreenDialogWrapperComponent;
    const hetmapDialog = modalRef.addComponent<HeatmapDialogComponent>(
      HeatmapDialogComponent
    );
    hetmapDialog.userData = this.userStatus;
  }

  public displayMedia(media: IMedia) {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: 'modal-lg full-dialog-opaque',
        animated: false
      }
    ).content as FullScreenDialogWrapperComponent;
    const imageDialog = modalRef.addComponent<MediaModalViewComponent>(
      MediaModalViewComponent
    );
    imageDialog.setMedia(media, this.comment.images);
  }

  public isMediaSupported(media: ILegacyMedia): boolean {
    return (
      media.disqusMediaType === '1' ||
      media.disqusMediaType === '2' ||
      media.disqusMediaType === '3'
    );
  }

  public ngOnDestroy(): void {
    super.ngOnDestroy();
  }

  public ngOnInit(): void {
    this.essentialDataService
      .getEssentialData()
      .pipe(
        map((x) =>
          find(x.watchedForums, (f) => f.disqusID === this.comment.forumId)
        )
      )
      .subscribe((x) => {
        this.watchedForum = x;
        if (this.comment) {
          this.formatHighlight();
        }
      });
    this.userId = this.comment.commentBody.author.userId;
    super.ngOnInit();
  }

  public async openFiles(): Promise<any> {
    await this.router.navigate([
      'user-file',
      this.comment.commentBody.author.userId
    ]);
  }

  public openImages(): void {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: 'modal-lg full-dialog-solid',
        animated: false
      }
    ).content as FullScreenDialogWrapperComponent;
    const mediaContainer = modalRef.addComponent<MediaContainerComponent>(
      MediaContainerComponent
    );
    mediaContainer.displayedInDialog = true;
    mediaContainer.userId = this.userStatus.userId;
    mediaContainer.initView();
  }

  public openUserFileDialog() {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: 'modal-lg full-dialog-solid',
        animated: false
      }
    ).content as FullScreenDialogWrapperComponent;
    const userFiles = modalRef.addComponent<UserFileComponent>(
      UserFileComponent
    );
    userFiles.displayedInDialog = true;
    userFiles.userId = this.comment.commentBody.author.userId;
    userFiles.init();
  }

  public removeUserFromWatchList(): void {
    this.userManagementService
      .removeUserFromWatchList(this.comment.commentBody.author.userId)
      .pipe(monitor(this.userStatusStreamMonitor))
      .subscribe((_) => {
        this.queryUserStatus();
      });
  }

  // #endregion Public Methods (12)

  // #region Private Methods (1)

  // TODO: Ugly, refactor this
  private formatHighlight() {
    let highlightedMessage = this.comment.commentBody.message.formatted;
    const linkStyle = maybe(this.watchedForum)
      .map((wf) => wf.visualData)
      .map(
        (wd) =>
          `style="color: ${
            wd.foregroundColor
          }; font-weight: bold; text-decoration: underline"`
      )
      .orElse('');

    const linkRegexToReplace = new RegExp('<a ', 'gi');
    highlightedMessage = highlightedMessage.replace(
      linkRegexToReplace,
      '<a ' + linkStyle
    );

    if (this.highlights) {
      const highlightStyle = maybe(this.watchedForum)
        .map((wf) => wf.visualData)
        .map(
          (wd) =>
            `style="background-color: ${wd.foregroundColor}; color: ${
              wd.backgroundColor
            }"`
        )
        .orElse('');

      for (const highlight of this.highlights) {
        const regexToReplace = new RegExp(`${highlight}(?![^<]*?<\\/a>)`, 'gi');
        highlightedMessage = highlightedMessage.replace(
          regexToReplace,
          '<span class="highlight" ' + highlightStyle + '>$&</span>'
        );
      }
    }
    if (this.comment.images) {
      for (const image of this.comment.images) {
        const regexToReplace = new RegExp(
          `<a(.*)${image.resolvedUrl}(.*)</a>`,
          'gi'
        );
        highlightedMessage = highlightedMessage.replace(regexToReplace, '');
      }
    }
    if (this.comment.unsavedMedia) {
      for (const media of this.comment.unsavedMedia) {
        if (this.isMediaSupported(media)) {
          const regexToReplace = new RegExp(
            `<a(.*)${media.resolvedUrl}(.*)</a>`,
            'gi'
          );
          highlightedMessage = highlightedMessage.replace(regexToReplace, '');
        }
      }
      /*const youtubeRegex = new RegExp(
        "<a(.*)http(s?):\\/\\/(.*)youtube.com(.*)</a>",
        "gi"
      );*/
    }
    this.commentMessage = highlightedMessage;
  }

  // #endregion Private Methods (1)
}
