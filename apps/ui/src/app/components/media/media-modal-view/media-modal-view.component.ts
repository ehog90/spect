import { ChangeDetectorRef, Component } from '@angular/core';
import { IComment, IMedia } from '@app/interfaces';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';
import { CommentDataService } from '@services/data/comment-data.service';
import { findIndex, from, toArray } from 'ix/iterable';
import { slice as iterableSlice, take } from 'ix/iterable/operators';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';

@Component({
   selector: 'regor-media-modal-view',
   templateUrl: './media-modal-view.component.html',
   styleUrls: ['./media-modal-view.component.scss'],
})
export class MediaModalViewComponent {
   // #region Properties (7)

   private _index = 0;

   public imageView = true;
   public images: IMedia[] = [];
   public lowerArray: IMedia[] = [];
   public mediaComments: IComment[] = [];
   public streamMonitor = createMonitor();
   public upperArray: IMedia[] = [];

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor(
      public modalRef: BsModalRef,
      public backendService: BackendService,
      private commentDataService: CommentDataService,
      private toastr: ToastrService,
      private changeDetection: ChangeDetectorRef
   ) {}

   // #endregion Constructors (1)

   // #region Public Accessors (3)

   public get currentMedia(): IMedia {
      return this.images[this.index];
   }

   public get index() {
      return this._index;
   }

   public set index(value: number) {
      this._index = this.getIndex(value);
      this.commentDataService
         .getCommentsForSavedMedia(this.currentMedia.name)
         .pipe(monitor(this.streamMonitor))
         .subscribe((x) => (this.mediaComments = x));
   }

   // #endregion Public Accessors (3)

   // #region Public Methods (6)

   public changeIndex(by: number) {
      this.imageView = true;
      this.index += by;
      this.changeDetection.markForCheck();
      this.setSubArrays();
   }

   public displayCopySuccessMessage(url: string) {
      this.toastr.success(url, 'Kép elérési út a vágólapra másolva!', {
         tapToDismiss: true,
      });
   }

   public downloadImg() {
      const link = document.createElement('a');
      link.href = this.backendService.getSavedMediaSrc(this.currentMedia.name, false);
      link.download = 'spect_' + this.currentMedia.name;
      document.body.appendChild(link);
      link.click();
   }

   public selectMedia(media: IMedia) {
      this.index = findIndex(this.images, (x) => x.name === media.name) - 1;
      this.setSubArrays();
      this.imageView = true;
   }

   public setMedia(currentMedia: IMedia, allEntries: IMedia[]) {
      this.images = allEntries;
      this.index = findIndex(this.images, (x) => x.name === currentMedia.name) - 1;
      this.setSubArrays();
   }

   public toggleComments() {
      this.imageView = !this.imageView;
   }

   // #endregion Public Methods (6)

   // #region Private Methods (2)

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
      const lower = this.getIndex(this.index - count, true);
      this.upperArray = from(this.images)
         .pipe(iterableSlice(this.getIndex(this.index + 1, true), count))
         .pipe(toArray);
      this.lowerArray = from(this.images)
         .pipe(iterableSlice(lower, this.getIndex(this.index, true)), take(5))
         .pipe(toArray);
   }

   // #endregion Private Methods (2)
}
