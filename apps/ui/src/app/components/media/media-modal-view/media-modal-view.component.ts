import { ChangeDetectorRef, Component } from '@angular/core';
import { findIndex, slice } from 'lodash';
import { BsModalRef } from 'ngx-bootstrap';
import { ToastrService } from 'ngx-toastr';

import { IComment, IMedia } from '../../../interfaces';
import { createMonitor, monitor } from '../../../rx-extensions';
import { BackendService } from '../../../services';

@Component({
  selector: "regor-media-modal-view",
  templateUrl: "./media-modal-view.component.html",
  styleUrls: ["./media-modal-view.component.scss"]
})
export class MediaModalViewComponent {
  private _index = 0;
  public imageView = true;
  public images: IMedia[] = [];
  public lowerArray: IMedia[] = [];
  public upperArray: IMedia[] = [];
  public streamMonitor = createMonitor();
  public mediaComments: IComment[] = [];

  public get index() {
    return this._index;
  }

  public get currentMedia(): IMedia {
    return this.images[this.index];
  }

  public set index(value: number) {
    this._index = this.getIndex(value);
    this.backendService
      .getCommentsForSavedMedia(this.currentMedia.name)
      .pipe(monitor(this.streamMonitor))
      .subscribe((x) => (this.mediaComments = x));
  }

  constructor(
    public modalRef: BsModalRef,
    public backendService: BackendService,
    private toastr: ToastrService,
    private changeDetection: ChangeDetectorRef
  ) {}

  private getIndex(value: number, lastAppend = false) {
    if (value > this.images.length - 1) {
      return this.images.length + (lastAppend ? 0 : -1);
    } else if (value < 0) {
      return 0;
    } else {
      return value;
    }
  }

  private setSubArrays() {
    const count = 5;
    const upper = this.getIndex(this.index + count + 1, true);
    this.upperArray = slice(
      this.images,
      this.getIndex(this.index + 1, true),
      upper
    );
    const lower = this.getIndex(this.index - count, true);
    this.lowerArray = slice(
      this.images,
      lower,
      this.getIndex(this.index, true)
    );
  }

  public changeIndex(by: number) {
    this.imageView = true;
    this.index += by;
    this.changeDetection.markForCheck();
    this.setSubArrays();
  }

  public downloadImg() {
    const link = document.createElement("a");
    link.href = this.backendService.getSavedMediaSrc(
      this.currentMedia.name,
      false
    );
    link.download = "regospect_" + this.currentMedia.name;
    document.body.appendChild(link);
    link.click();
  }

  public displayCopySuccessMessage(url: string) {
    this.toastr.success(url, "Kép elérési út a vágólapra másolva!", {
      tapToDismiss: true
    });
  }

  public setMedia(currentMedia: IMedia, allEntries: IMedia[]) {
    this.images = allEntries;
    this.index = findIndex(this.images, (x) => x.name === currentMedia.name);
    this.setSubArrays();
  }

  public selectMedia(media: IMedia) {
    this.index = findIndex(this.images, (x) => x.name === media.name);
    this.setSubArrays();
    this.imageView = true;
  }

  public toggleComments() {
    this.imageView = !this.imageView;
  }
}
