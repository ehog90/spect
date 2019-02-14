import {
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output
} from "@angular/core";
import { Router } from "@angular/router";
import { find } from "lodash";
import { BsModalService } from "ngx-bootstrap";
import { map } from "rxjs/operators";
import { UserFileComponent } from "./../files/user-file/user-file.component";
import { FullScreenDialogWrapperComponent } from "./../full-screen-dialog-wrapper/full-screen-dialog-wrapper";
import { MediaViewComponent } from "./../media/media-view/media-view.component";

import { ComponentWithUserStatus } from "../../components-base";
import { accordionAnimations } from "../../constants";
import {
  IComment,
  ILegacyMedia,
  IMedia,
  IWatchedForum
} from "../../interfaces";
import { monitor } from "../../rx-extensions";
import {
  BackendService,
  StringService,
  UserManagementService,
  UserStatusService
} from "../../services";
import { HeatmapDialogComponent } from "../heatmap/heatmap-dialog/heatmap-dialog.component";
import { MediaModalViewComponent } from "../media/media-modal-view/media-modal-view.component";

@Component({
  selector: "regor-comment",
  templateUrl: "./comment.component.html",
  styleUrls: ["./comment.component.scss"],
  animations: accordionAnimations(200)
})
export class CommentComponent extends ComponentWithUserStatus
  implements OnInit, OnDestroy {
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

  constructor(
    public backendService: BackendService,
    private router: Router,
    private bsModalService: BsModalService,
    private userManagementService: UserManagementService,
    userStatusHelperService: UserStatusService,
    public stringService: StringService
  ) {
    super(userStatusHelperService);
  }

  public isMediaSupported(media: ILegacyMedia): boolean {
    return (
      media.disqusMediaType === "1" ||
      media.disqusMediaType === "2" ||
      media.disqusMediaType === "3"
    );
  }

  public ngOnInit(): void {
    if (this.comment) {
      let highlightedMessage = this.comment.commentBody.message.formatted;
      if (this.highlights) {
        for (const highlight of this.highlights) {
          const regexToReplace = new RegExp(
            `${highlight}(?![^<]*?<\\/a>)`,
            "gi"
          );
          highlightedMessage = highlightedMessage.replace(
            regexToReplace,
            '<span class="highlight">$&</span>'
          );
        }
      }
      if (this.comment.images) {
        for (const image of this.comment.images) {
          const regexToReplace = new RegExp(
            `<a(.*)${image.resolvedUrl}(.*)</a>`,
            "gi"
          );
          highlightedMessage = highlightedMessage.replace(regexToReplace, "");
        }
      }
      if (this.comment.unsavedMedia) {
        for (const media of this.comment.unsavedMedia) {
          if (this.isMediaSupported(media)) {
            const regexToReplace = new RegExp(
              `<a(.*)${media.resolvedUrl}(.*)</a>`,
              "gi"
            );
            highlightedMessage = highlightedMessage.replace(regexToReplace, "");
          }
        }
        const youtubeRegex = new RegExp(
          "<a(.*)http(s?):\\/\\/(.*)youtube.com(.*)</a>",
          "gi"
        );
        highlightedMessage = highlightedMessage.replace(youtubeRegex, "");
      }
      this.commentMessage = highlightedMessage;
      this.backendService
        .getAllWatchedForums()
        .pipe(map((x) => find(x, (f) => f.disqusID === this.comment.forumId)))
        .subscribe((x) => (this.watchedForum = x));
    }
    this.userId = this.comment.commentBody.author.userId;

    super.ngOnInit();
  }

  public displayMedia(media: IMedia) {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: "modal-lg full-dialog-opaque",
        animated: false
      }
    ).content as FullScreenDialogWrapperComponent;
    const imageDialog = modalRef.addComponent<MediaModalViewComponent>(
      MediaModalViewComponent
    );
    imageDialog.setMedia(media, this.comment.images);
  }

  public ngOnDestroy() {
    super.ngOnDestroy();
  }

  public openFiles() {
    this.router.navigate(["user-file", this.comment.commentBody.author.userId]);
  }

  public openImages() {
    const modalRef = this.bsModalService.show(
      FullScreenDialogWrapperComponent,
      {
        class: "modal-lg full-dialog-solid",
        animated: false
      }
    ).content as FullScreenDialogWrapperComponent;
    const mediaView = modalRef.addComponent<MediaViewComponent>(
      MediaViewComponent
    );
    mediaView.displayedInDialog = true;
    mediaView.userStatus = this.userStatus;
  }

  public removeUserFromWatchList() {
    this.userManagementService
      .removeUserFromWatchList(this.comment.commentBody.author.userId)
      .pipe(monitor(this.userStatusStreamMonitor))
      .subscribe((_) => {
        this.queryUserStatus();
      });
  }

  public addUserToWatchList() {
    this.userManagementService
      .addUserToWatchList(this.comment.commentBody.author.userId)
      .pipe(monitor(this.userStatusStreamMonitor))
      .subscribe((_) => {
        this.queryUserStatus();
      });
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
    userFiles.userId = this.comment.commentBody.author.userId;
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
    const userFiles = modalRef.addComponent<UserFileComponent>(
      UserFileComponent
    );
    userFiles.displayedInDialog = true;
    userFiles.userId = this.comment.commentBody.author.userId;
    userFiles.init();
  }

  public blockUser() {
    this.userManagementService
      .blockUser(this.userId)
      .pipe(monitor(this.userStatusStreamMonitor))
      .subscribe((_) => {
        this.queryUserStatus();
      });
  }
}
