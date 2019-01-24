import { Component, Input, OnDestroy, OnInit } from "@angular/core";
import { Router } from "@angular/router";
import { BsModalService } from "ngx-bootstrap";
import { IUserNameWithId } from "./../../../interfaces";
import { maybe, Maybe } from "./../../../maybe/maybe";

import { ComponentWithUserStatus } from "../../../components-base";
import { IUser } from "../../../interfaces";
import {
  BackendService,
  GlyphService,
  UserStatusService
} from "../../../services";
import { HeatmapDialogComponent } from "../../heatmap/heatmap-dialog/heatmap-dialog.component";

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
  public userId: string;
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
    const modalRef = this.bsModalService.show(HeatmapDialogComponent, {
      class: "modal-lg full-dialog"
    }).content as HeatmapDialogComponent;
    modalRef.userData = this.userStatus;
  }

  public openImages() {
    this.router.navigate([
      "media-view",
      this.userStatus.userId,
      { expand: true }
    ]);
  }

  public openFiles() {
    this.router.navigate(["user-file", this.userStatus.userId]);
  }

  public ngOnDestroy() {
    super.ngOnDestroy();
  }
}
