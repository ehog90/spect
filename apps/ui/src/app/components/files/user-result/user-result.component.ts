import { Component, Input, OnDestroy, OnInit } from "@angular/core";
import { Router } from "@angular/router";
import { BsModalService } from "ngx-bootstrap";
import { IUserNameWithId } from "./../../../interfaces";
import { maybe, Maybe } from "./../../../maybe/maybe";
import { MediaViewComponent } from "./../../media/media-view/media-view.component";

import { ComponentWithUserStatus } from "../../../components-base";
import { IUser } from "../../../interfaces";
import {
  BackendService,
  GlyphService,
  UserStatusService
} from "../../../services";
import { FullScreenDialogWrapperComponent } from "../../full-screen-dialog-wrapper/full-screen-dialog-wrapper";
import { HeatmapDialogComponent } from "../../heatmap/heatmap-dialog/heatmap-dialog.component";
import { MediaContainerComponent } from "../../media/media-container/media-container.component";
import { UserFileComponent } from "../user-file/user-file.component";

@Component({
  selector: "regor-user-result",
  templateUrl: "./user-result.component.html",
  styleUrls: ["./user-result.component.scss"]
})
export class UserResultComponent extends ComponentWithUserStatus
  implements OnInit, OnDestroy {
  @Input()
  public user: IUserNameWithId;
  @Input()
  public userI: string;
  @Input()
  public allowRefresh = false;
  @Input()
  public userStatus: IUser;
  @Input()
  public hideProps = false;
  @Input()
  public extraContent = false;
  @Input()
  public showStatsButton = true;

  public get forumsWithGlyphs(): string[] {
    if (this.userForumActivity) {
      return this.userForumActivity.mostCommonForums.filter((x) =>
        this.glyphService.forumHasGlyph(x)
      );
    }
    return [];
  }

  constructor(
    userStatusHelperService: UserStatusService,
    private bsModalService: BsModalService,
    public glyphService: GlyphService,
    private router: Router
  ) {
    super(userStatusHelperService);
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

  public displayHeatmap() {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: "modal-lg full-dialog-transparent",
        animated: false
      }
    ).content as FullScreenDialogWrapperComponent;
    const hetmapDialog = modalRef.addComponent<HeatmapDialogComponent>(
      HeatmapDialogComponent
    );
    hetmapDialog.userData = this.userStatus;
  }

  public openFiles() {
    this.router.navigate(["user-file", this.userStatus.userId]);
  }

  public openUserFileDialog() {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: "modal-lg full-dialog-solid",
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

  public openImagesDialog() {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: "modal-lg full-dialog-solid",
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

  public ngOnDestroy() {
    super.ngOnDestroy();
  }
}
