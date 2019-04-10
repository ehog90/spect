import { Component, OnInit } from "@angular/core";
import { Input, OnChanges } from "@angular/core";
import { Router } from "@angular/router";
import { IMedia, IUser } from "@app/interfaces";
import { FullScreenDialogWrapperComponent } from "@components/full-screen-dialog-wrapper/full-screen-dialog-wrapper";
import { tileStaggeringAnimations } from "@constants/animations";
import { maybe } from "@maybe/maybe";
import { createMonitor, monitor } from "@rx/stream-monitor";
import { BackendService } from "@services/backend.service";
import { BsModalService } from "ngx-bootstrap";
import { Observable, Subscription } from "rxjs";
import { MediaModalViewComponent } from "../media-modal-view/media-modal-view.component";

type PicturesToDisplay = "ALL" | "GIF" | "STILL";

@Component({
  selector: "regor-media-container",
  templateUrl: "./media-container.component.html",
  styleUrls: ["./media-container.component.scss"],
  animations: [tileStaggeringAnimations]
})
export class MediaContainerComponent implements OnInit, OnChanges {
  @Input()
  public userId!: string;
  @Input()
  public limit = 250;
  @Input()
  public offset = 0;
  @Input()
  public displayedInDialog;
  public hasMore = true;

  public streamMonitor = createMonitor();
  public picturesToDisplay: PicturesToDisplay = "ALL";
  private mediaSubscription!: Subscription;
  private _savedMedia: IMedia[] = [];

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

  private source(amount: number = 0): Observable<IMedia> {
    return this.userId
      ? this.backendService.getSavedMediaByUserIdSse(
          this.userId,
          this.limit,
          this.offset + amount * this.limit
        )
      : this.backendService.getSavedMediaLastDaySse(
          this.limit,
          this.offset + amount * this.limit
        );
  }

  constructor(
    private backendService: BackendService,
    private bsModalService: BsModalService,
    private router: Router
  ) {}

  private clearMediaItems() {
    this.savedMedia = [];
  }

  private addSavedMedia(media: IMedia) {
    this.savedMedia.push(media);
  }

  private mediaFetchCompleted(direction: number) {
    this.hasMore = this.savedMedia.length === this.limit;
    this.offset += direction * this.limit;
  }

  public setPicturesToDisplay(picturesToDisplay: PicturesToDisplay) {
    this.picturesToDisplay = picturesToDisplay;
  }

  public userSelected(user: IUser) {
    this.router.navigate(["media-view", user.userId]);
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

  public initView() {
    this.clearMediaItems();
    this.mediaSubscription = this.source(0)
      .pipe(monitor(this.streamMonitor))
      .subscribe(
        (savedMedia) => this.addSavedMedia(savedMedia),
        () => {},
        () => this.mediaFetchCompleted(0)
      );
  }
  public ngOnChanges() {
    this.initView();
  }
  public ngOnInit() {}
  public paginate(direction: number /*-1 or 1 */) {
    this.clearMediaItems();
    maybe(this.mediaSubscription).do((ms) => ms.unsubscribe());
    this.mediaSubscription = this.source(direction)
      .pipe(monitor(this.streamMonitor))
      .subscribe(
        (savedMedia) => this.addSavedMedia(savedMedia),
        () => {},
        () => this.mediaFetchCompleted(direction)
      );
  }
}
