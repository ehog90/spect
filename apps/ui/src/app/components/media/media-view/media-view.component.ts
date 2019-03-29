import { Component, OnInit } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { BsModalService } from "ngx-bootstrap";
import { forkJoin, of } from "rxjs";
import { tileStaggeringAnimations } from "../../../constants";
import { IMedia, IUser, IWatchedForum } from "../../../interfaces";
import { maybe } from "../../../maybe";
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
  public userId!: string;
  public picturesToDisplay: PicturesToDisplay = "ALL";
  public get savedMedia(): IMedia[] {
    switch (this.picturesToDisplay) {
      case "ALL":
        return this._savedMedia;
      case "GIF":
        return this._savedMedia.filter((x) => x.isAnimated);
      case "STILL":
      default:
        return this._savedMedia.filter((x) => !x.isAnimated);
    }
  }
  public set savedMedia(value: IMedia[]) {
    this._savedMedia = value;
  }
  public watchedForums: IWatchedForum[] = [];
  public streamMonitor = createMonitor();
  public userStatus: IUser | null = null;
  public displayedInDialog = false;
  public limit = 250;
  public offset = 0;
  public hasMore = true;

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
    const routeSubscription = this.activatedRoute.params.subscribe((x) => {
      maybe(x.userId).do(
        (userId) => (this.userId = userId === "all" ? null : userId)
      );
    });
    this.addSubscription(routeSubscription);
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
        this.offset = 0;
        const mediaSource =
          x["userId"] === "all"
            ? this.backendService.getSavedMediaLastDay(this.limit, this.offset)
            : this.backendService.getSavedMediaByUserId(
                x["userId"],
                this.limit,
                this.offset
              );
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
            this.setSavedMedia(savedMedia, 0);
            this.watchedForums = essentialData.watchedForums;
            this.userStatus = userInfo;
            this.picturesToDisplay = "ALL";
          });
      });
      this.addSubscription(routeSubscription);
    } else {
      forkJoin(
        this.backendService.getSavedMediaByUserId(
          this.userStatus.userId,
          this.limit,
          this.offset
        ),
        this.backendService.getEssentialData()
      )
        .pipe(monitor(this.streamMonitor))
        .subscribe(([savedMedia, essentialData]) => {
          this.setSavedMedia(savedMedia, 0);
          this.watchedForums = essentialData.watchedForums;
          this.picturesToDisplay = "ALL";
        });
    }
  }

  private setSavedMedia(savedMedia: IMedia[], amount: number) {
    this.savedMedia = savedMedia;
    this.hasMore = savedMedia.length === this.limit;
    if (this.hasMore) {
      this.offset += amount;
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
  public paginate(amount: number) {
    const mediaSource = !this.userStatus
      ? this.backendService.getSavedMediaLastDay(
          this.limit,
          this.offset + amount * this.limit
        )
      : this.backendService.getSavedMediaByUserId(
          this.userStatus.userId,
          this.limit,
          this.offset + amount * this.limit
        );
    mediaSource.pipe(monitor(this.streamMonitor)).subscribe((savedMedia) => {
      this.setSavedMedia(savedMedia, amount * this.limit);
    });
  }
}
