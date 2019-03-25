import { Component, OnInit } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { BsModalService } from "ngx-bootstrap";
import { forkJoin, of } from "rxjs";
import { map } from "rxjs/operators";
import { tileStaggeringAnimations } from "../../../constants";
import {
  IMedia,
  IMediaByForum,
  IUser,
  IWatchedForum
} from "../../../interfaces";
import { createMonitor, monitor } from "../../../rx-extensions";
import { BackendService, GlyphService } from "../../../services";
import { FullScreenDialogWrapperComponent } from "../../full-screen-dialog-wrapper/full-screen-dialog-wrapper";
import { MediaModalViewComponent } from "../media-modal-view/media-modal-view.component";
import { ObservableComponent } from "./../../../components-base/observable.component";

type PicturesToDisplay = "ALL" | "GIF" | "STILL";

@Component({
  selector: "regor-media-view",
  templateUrl: "./media-view.component.html",
  styleUrls: ["./media-view.component.scss"],
  animations: [tileStaggeringAnimations]
})
export class MediaViewComponent extends ObservableComponent implements OnInit {
  private _savedMedia: IMedia[] = [];
  private _picturesToDisplay: PicturesToDisplay = "ALL";
  public savedMedia: IMedia[] = [];
  public watchedForums: IWatchedForum[] = [];
  public streamMonitor = createMonitor();
  public userStatus: IUser | null = null;
  public collapsedByDefault = false;
  public displayedInDialog = false;

  public get picturesToDisplay() {
    return this._picturesToDisplay;
  }
  public set picturesToDisplay(value: PicturesToDisplay) {
    this._picturesToDisplay = value;
    switch (this._picturesToDisplay) {
      case "ALL":
        this.savedMedia = this._savedMedia;
        break;
      case "GIF":
        this.savedMedia = this._savedMedia.filter((x) => x.isAnimated);
        break;
      case "STILL":
      default:
        this.savedMedia = this._savedMedia.filter((x) => !x.isAnimated);
    }
  }

  constructor(
    public backendService: BackendService,
    private bsModalService: BsModalService,
    private activatedRoute: ActivatedRoute,
    private router: Router,
    public glyphService: GlyphService
  ) {
    super();
  }

  public ngOnInit() {
    this.getImages();
  }

  public setPicturesToDisplay(picturesToDisplay: PicturesToDisplay) {
    this.picturesToDisplay = picturesToDisplay;
  }

  public displayMedia(media: IMedia, entries: IMedia[]) {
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
    imageDialog.setMedia(media, entries);
  }

  public getImages() {
    if (!this.displayedInDialog) {
      const routeSubscription = this.activatedRoute.params.subscribe((x) => {
        this.collapsedByDefault = x["expand"];
        const mediaSource =
          x["userId"] === "all"
            ? this.backendService.getSavedMediaLastDay()
            : this.backendService.getSavedMediaByUserId(x["userId"]);
        const userInfoSource =
          x["userId"] === "all"
            ? of(null)
            : this.backendService.getUserData(x["userId"], false, false, false);

        forkJoin(
          mediaSource,
          userInfoSource,
          this.backendService.getEssentialData()
        )
          .pipe(monitor(this.streamMonitor))
          .subscribe(([savedMedia, userInfo, essentialData]) => {
            this._savedMedia = savedMedia;
            this.watchedForums = essentialData.watchedForums;
            this.userStatus = userInfo;
            this.picturesToDisplay = "ALL";
          });
      });
      this.addSubscription(routeSubscription);
    } else {
      forkJoin(
        this.backendService.getSavedMediaByUserId(this.userStatus.userId),
        this.backendService.getEssentialData()
      )
        .pipe(monitor(this.streamMonitor))
        .subscribe(([savedMedia, essentialData]) => {
          this._savedMedia = savedMedia;
          this.watchedForums = essentialData.watchedForums;
          this.picturesToDisplay = "ALL";
        });
    }
  }

  public openFiles() {
    this.router.navigate(["user-file", this.userStatus.userId]);
  }

  public userSelected(user: IUser) {
    this.router.navigate(["media-view", user.userId]);
  }

  public getWatchedForumFor(forumId: string): IWatchedForum | null {
    return this.watchedForums.find((x) => x.disqusID === forumId);
  }
}
