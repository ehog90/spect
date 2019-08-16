import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IUser, IUserNameWithId } from '@app/interfaces';
import { ComponentWithUserStatus } from '@components-base/component-with-user-status';
import { FullScreenDialogWrapperComponent } from '@components/full-screen-dialog-wrapper/full-screen-dialog-wrapper';
import { HeatmapDialogComponent } from '@components/heatmap/heatmap-dialog/heatmap-dialog.component';
import { MediaContainerComponent } from '@components/media/media-container/media-container.component';
import { GlyphService } from '@services/glyph.service';
import { UserStatusService } from '@services/user-status.service';
import { BsModalService } from 'ngx-bootstrap';

import { UserFileComponent } from '../user-file/user-file.component';

@Component({
  selector: 'regor-user-result',
  templateUrl: './user-result.component.html',
  styleUrls: ['./user-result.component.scss']
})
export class UserResultComponent extends ComponentWithUserStatus
  implements OnInit, OnDestroy {
  // #region Properties (7)

  @Input()
  public allowRefresh = false;
  @Input()
  public extraContent = false;
  @Input()
  public hideProps = false;
  @Input()
  public showStatsButton = true;
  @Input()
  public user: IUserNameWithId;
  @Input()
  public userI: string;
  @Input()
  public userStatus: IUser;

  // #endregion Properties (7)

  // #region Constructors (1)

  constructor(
    userStatusHelperService: UserStatusService,
    private bsModalService: BsModalService,
    public glyphService: GlyphService,
    private router: Router
  ) {
    super(userStatusHelperService);
  }

  // #endregion Constructors (1)

  // #region Public Accessors (1)

  public get forumsWithGlyphs(): string[] {
    if (this.userForumActivity) {
      return this.userForumActivity.mostCommonForums.filter((x) =>
        this.glyphService.forumHasGlyph(x)
      );
    }
    return [];
  }

  // #endregion Public Accessors (1)

  // #region Public Methods (6)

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

  public ngOnDestroy() {
    super.ngOnDestroy();
  }

  public ngOnInit() {
    this.fetchUserForumActivity = true;
    if (this.userStatus) {
      this.userId = this.userStatus.userId;
    } else if (this.user) {
      this.userId = this.user.userId;
    }
    if (this.userId || this.allowRefresh) {
      super.ngOnInit();
    }
  }

  public openFiles() {
    this.router.navigate(['user-file', this.userStatus.userId]);
  }

  public openImagesDialog() {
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
    userFiles.userId = this.userId;
    userFiles.init();
  }

  // #endregion Public Methods (6)
}
