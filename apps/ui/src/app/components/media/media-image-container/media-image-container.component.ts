import {
  AfterContentInit,
  Component,
  ElementRef,
  HostListener,
  Input,
  OnDestroy,
  ViewChild
} from "@angular/core";
import { BsModalService } from "ngx-bootstrap";
import { timer, Subject } from "rxjs";
import { debounceTime, distinctUntilChanged, map } from "rxjs/operators";

import { ObservableComponent } from "../../../components-base";
import { IMedia } from "../../../interfaces";
import { MediaModalViewComponent } from "../media-modal-view/media-modal-view.component";

@Component({
  selector: "regor-media-image-container",
  templateUrl: "./media-image-container.component.html",
  styleUrls: ["./media-image-container.component.scss"]
})
export class MediaImageContainerComponent extends ObservableComponent
  implements AfterContentInit, OnDestroy {
  private sizeChanged = new Subject<number>();
  @Input()
  public mediaEntries: IMedia[] = [];
  @ViewChild("mediaEntryHost")
  public mediaEntryHost: ElementRef;
  public size = 0;
  public initFinished = false;

  public get columns() {
    if (this.size >= 2300) {
      return 24;
    } else if (this.size >= 2000) {
      return 20;
    } else if (this.size >= 1800) {
      return 18;
    } else if (this.size >= 1600) {
      return 16;
    } else if (this.size >= 1400) {
      return 14;
    } else if (this.size >= 1200) {
      return 12;
    } else if (this.size >= 1089) {
      return 10;
    } else if (this.size >= 909) {
      return 9;
    } else if (this.size >= 669) {
      return 7;
    } else if (this.size >= 489) {
      return 6;
    } else if (this.size >= 350) {
      return 5;
    } else if (this.size >= 250) {
      return 4;
    }
    return 3;
  }

  constructor(private bsModalService: BsModalService) {
    super();
  }

  @HostListener("window:resize", ["$event"])
  private onResize() {
    this.sizeChanged.next(this.mediaEntryHost.nativeElement.offsetWidth);
  }

  public displayMedia(media: IMedia) {
    const modalRef = this.bsModalService.show(MediaModalViewComponent, {
      class: "modal-lg image-dialog"
    }).content as MediaModalViewComponent;
    modalRef.setMedia(media, this.mediaEntries);
  }

  public ngAfterContentInit(): void {
    this.addSubscription(
      timer(0, 40)
        .pipe(
          map((_) => this.mediaEntryHost.nativeElement.offsetWidth),
          distinctUntilChanged()
        )
        .subscribe((x) => {
          this.sizeChanged.next(this.mediaEntryHost.nativeElement.offsetWidth);
        })
    );
    this.addSubscription(
      this.sizeChanged
        .pipe(
          distinctUntilChanged(),
          debounceTime(0)
        )
        .subscribe((size) => {
          this.size = Math.ceil(size);
          this.initFinished = true;
        })
    );
    this.sizeChanged.next(this.mediaEntryHost.nativeElement.offsetWidth);
  }
}
