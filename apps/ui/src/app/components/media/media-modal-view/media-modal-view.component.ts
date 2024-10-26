import { ChangeDetectorRef, Component, signal, inject } from '@angular/core';
import { IComment, IMedia } from '@app/interfaces';
import { BackendService } from '@services/backend.service';
import { CommentDataService } from '@services/data/comment-data.service';
import { MediaDataService } from '@services/data/media-data.service';
import slice from 'lodash/slice';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { MediaItemComponent } from '../media-item/media-item.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { LoadingDecoratorComponent } from '../../loading-decorator/loading-decorator.component';
import { CommentComponent } from '../../comment/comment.component';
import { NgxCopyPasteDirective } from 'ngx-copypaste';

@Component({
   selector: 'regor-media-modal-view',
   template: `
      @if (images.length > 1) {
         <div class="d-flex align-items-center justify-content-center mb-2">
            <div class="preview d-flex justify-content-end">
               @for (media of lowerArray; track media) {
                  <regor-media-item
                     [savedMedia]="media"
                     (mediaSelected)="selectMedia(media)"
                     [hideDetails]="true"
                  ></regor-media-item>
               }
            </div>
            <div class="color-primary d-flex m-1 m-md-4">
               <a
                  class="navigator me-1 me-md-2"
                  [class.text-secondary]="lowerArray.length === 0"
                  (click)="$event.stopPropagation(); changeIndex(-1)"
               >
                  <fa-icon [icon]="['fas', 'chevron-circle-left']"></fa-icon>
               </a>
               <a
                  class="navigator me-1 me-md-2"
                  [class.text-secondary]="upperArray.length === 0"
                  (click)="$event.stopPropagation(); changeIndex(1)"
               >
                  <fa-icon [icon]="['fas', 'chevron-circle-right']"></fa-icon>
               </a>
            </div>
            <div class="preview d-flex justify-content-start">
               @for (media of upperArray; track media) {
                  <regor-media-item
                     [savedMedia]="media"
                     (mediaSelected)="selectMedia(media)"
                     [hideDetails]="true"
                  ></regor-media-item>
               }
            </div>
         </div>
      }
      <div class="d-flex align-items-center justify-content-center mb-3 flex-wrap" (click)="modalRef.hide()">
         <button class="btn btn-outline-primary m-1" (click)="modalRef.hide()">
            <fa-icon [icon]="['fas', 'times-circle']" class="me-1"></fa-icon>Bezárás
         </button>

         <button class="btn btn-outline-primary m-1" (click)="$event.stopPropagation(); downloadImg()">
            <fa-icon [icon]="['fas', 'download']" class="me-1"></fa-icon> Letöltés
         </button>

         <button
            class="btn btn-outline-primary m-1"
            type="button"
            (click)="
               $event.stopPropagation(); cp.copy(); displayCopySuccessMessage(currentMedia?.resolvedUrl)
            "
         >
            <fa-icon [icon]="['fas', 'clipboard']" class="me-1"></fa-icon> Kép URL Másolása
         </button>

         @if (imageView) {
            <button class="btn btn-outline-primary m-1" (click)="$event.stopPropagation(); toggleComments()">
               <fa-icon [icon]="['fas', 'comments']" class="me-1"></fa-icon> Kommentek
            </button>
         }
         @if (!imageView) {
            <button class="btn btn-outline-primary m-1" (click)="$event.stopPropagation(); toggleComments()">
               <fa-icon [icon]="['fas', 'image']" class="me-1"></fa-icon> Teljes kép
            </button>
         }
      </div>
      <div class="d-none" ngxCopyPaste #cp="copy">
         {{ currentMedia?.resolvedUrl }}
      </div>
      <div class="d-flex align-items-center justify-content-center" (click)="modalRef.hide()">
         @if (imageView) {
            <img
               (click)="$event.stopPropagation()"
               [src]="mediaDataService.getSavedMediaSrc(currentMedia, false)"
            />
         }
      </div>
      @if (!imageView) {
         <div>
            <div class="container">
               <regor-loading-decorator [streamMonitor]="streamMonitor">
                  @for (comment of mediaComments; track comment) {
                     <regor-comment [comment]="comment"></regor-comment>
                  }
               </regor-loading-decorator>
            </div>
         </div>
      }
   `,
   styleUrls: ['./media-modal-view.component.scss'],
   standalone: true,
   imports: [
      MediaItemComponent,
      FaIconComponent,
      NgxCopyPasteDirective,
      LoadingDecoratorComponent,
      CommentComponent,
   ],
})
export class MediaModalViewComponent {
   readonly modalRef = inject(BsModalRef);
   readonly backendService = inject(BackendService);
   readonly mediaDataService = inject(MediaDataService);
   private readonly commentDataService = inject(CommentDataService);
   private readonly toastr = inject(ToastrService);
   private readonly changeDetection = inject(ChangeDetectorRef);

   // #region Properties (7)

   private _index = 0;
   public imageView = true;
   public images: IMedia[] = [];
   public lowerArray: IMedia[] = [];
   public mediaComments: IComment[] = [];
   public streamMonitor = createMonitor();
   public upperArray: IMedia[] = [];

   public urlDisplayed = signal(true);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {}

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
      link.href = this.mediaDataService.getSavedMediaSrc(this.currentMedia, false);
      link.download = 'spect_' + this.currentMedia.name;
      document.body.appendChild(link);
      link.click();
   }

   public selectMedia(media: IMedia) {
      this.index = this.images.findIndex((x) => x.name === media.name);
      this.setSubArrays();
      this.imageView = true;
   }

   public setMedia(currentMedia: IMedia, allEntries: IMedia[]) {
      this.images = allEntries;
      this.index = this.images.findIndex((x) => x.name === currentMedia.name);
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
      const upper = this.getIndex(this.index + count + 1, true);
      this.upperArray = slice(this.images, this.getIndex(this.index + 1, true), upper);
      const lower = this.getIndex(this.index - count, true);
      this.lowerArray = slice(this.images, lower, this.getIndex(this.index, true));
   }

   // #endregion Private Methods (2)
}
