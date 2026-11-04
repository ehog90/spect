import { ChangeDetectorRef, Component, signal, inject } from '@angular/core';
import { Comment } from '@app/types/comment.type';
import { Media } from '@app/types/media.type';
import { BackendService } from '@services/backend.service';
import { CommentDataService } from '@services/data/comment-data.service';
import { MediaDataService } from '@services/data/media-data.service';
import { Store } from '@ngxs/store';
import { SettingsState } from '@app/store/settings/settings.state';
import slice from 'lodash/slice';
import { RegorModalRef } from '@app/overlays/modal-ref';
import { ToastService } from '@services/toast.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { MediaItemComponent } from '../media-item/media-item.component';
import { CommentComponent } from '../../comment/comment.component';
import { StillImageComponent } from '../../still-image/still-image.component';
import { UiButtonComponent } from '../../ui/button/ui-button.component';
import { UiIconButtonComponent } from '../../ui/icon-button/ui-icon-button.component';
import { NgxCopyPasteDirective } from 'ngx-copypaste';
import { Subscription } from 'rxjs';

@Component({
   selector: 'regor-media-modal-view',
   template: `
      @if (images.length > 1) {
         <div class="mv-strip">
            <div class="mv-previews mv-previews-left">
               @for (media of lowerArray; track media) {
                  <regor-media-item
                     [savedMedia]="media"
                     (displayAction)="selectMedia(media)"
                     [hideDetails]="true"
                  />
               }
            </div>
            <div class="mv-nav">
               <regor-ui-icon-button
                  [icon]="['fas', 'chevron-left']"
                  [disabled]="lowerArray.length === 0"
                  ariaLabel="Előző"
                  (click)="$event.stopPropagation(); changeIndex(-1)"
               />
               <regor-ui-icon-button
                  [icon]="['fas', 'chevron-right']"
                  [disabled]="upperArray.length === 0"
                  ariaLabel="Következő"
                  (click)="$event.stopPropagation(); changeIndex(1)"
               />
            </div>
            <div class="mv-previews mv-previews-right">
               @for (media of upperArray; track media) {
                  <regor-media-item
                     [savedMedia]="media"
                     (displayAction)="selectMedia(media)"
                     [hideDetails]="true"
                  />
               }
            </div>
         </div>
      }
      <div class="mv-actions" (click)="modalRef.hide()">
         <regor-ui-button [icon]="['fas', 'times-circle']" (click)="modalRef.hide()">
            Bezárás
         </regor-ui-button>

         <regor-ui-button [icon]="['fas', 'download']" (click)="$event.stopPropagation(); downloadImg()">
            Letöltés
         </regor-ui-button>

         <regor-ui-button
            [icon]="['fas', 'clipboard']"
            (click)="
               $event.stopPropagation(); cp.copy(); displayCopySuccessMessage(currentMedia?.resolvedUrl)
            "
         >
            Kép URL Másolása
         </regor-ui-button>

         @if (imageView) {
            <regor-ui-button
               [icon]="['fas', 'comments']"
               (click)="$event.stopPropagation(); toggleComments()"
            >
               Kommentek
            </regor-ui-button>
         }
         @if (!imageView) {
            <regor-ui-button [icon]="['fas', 'image']" (click)="$event.stopPropagation(); toggleComments()">
               Teljes kép
            </regor-ui-button>
         }
      </div>
      <div hidden ngxCopyPaste #cp="copy">
         {{ currentMedia?.resolvedUrl }}
      </div>
      <div class="mv-stage" (click)="modalRef.hide()">
         @if (imageView) {
            @if (!animatedImagesEnabled() && currentMedia?.isAnimated) {
               <regor-still-image
                  class="mv-image still-fill"
                  [src]="mediaDataService.getSavedMediaSrc(currentMedia, false)"
                  (settled)="imageMonitor.setInactive()"
                  (click)="$event.stopPropagation()"
               />
            } @else {
               <img
                  class="mv-image"
                  (load)="imageMonitor.setInactive()"
                  (error)="imageMonitor.setInactive()"
                  (click)="$event.stopPropagation()"
                  [src]="mediaDataService.getSavedMediaSrc(currentMedia, false)"
               />
            }
            @if (imageMonitor().isActive) {
               <div class="mv-image-loader">
                  <div class="mv-spinner" role="status" aria-label="Kép betöltése"></div>
               </div>
            }
         } @else {
            <div
               class="mv-comments"
               [class.mv-loading]="streamMonitor().isActive"
               (click)="$event.stopPropagation()"
            >
               @if (streamMonitor().isActive) {
                  <div class="mv-spinner" role="status" aria-label="Kommentek betöltése"></div>
               } @else {
                  @for (comment of mediaComments; track comment) {
                     <regor-comment [comment]="comment" />
                  }
               }
            </div>
         }
      </div>
   `,
   styleUrls: ['./media-modal-view.component.scss'],
   imports: [
      MediaItemComponent,
      NgxCopyPasteDirective,
      CommentComponent,
      UiButtonComponent,
      UiIconButtonComponent,
      StillImageComponent,
   ],
})
export class MediaModalViewComponent {
   readonly modalRef = inject(RegorModalRef);
   readonly backendService = inject(BackendService);
   readonly mediaDataService = inject(MediaDataService);
   private readonly commentDataService = inject(CommentDataService);
   private readonly toastr = inject(ToastService);
   private readonly changeDetection = inject(ChangeDetectorRef);
   private readonly store = inject(Store);

   // #region Properties (7)

   private _index = 0;
   public imageView = true;
   public images: Media[] = [];
   public lowerArray: Media[] = [];
   public mediaComments: Comment[] = [];
   public animatedImagesEnabled = this.store.selectSignal(SettingsState.getAnimatedImagesEnabled);
   public streamMonitor = createMonitorSignal();
   public upperArray: Media[] = [];

   public urlDisplayed = signal(true);

   private readonly commentCache = new Map<string, Comment[]>();
   private commentsSub?: Subscription;
   public readonly imageMonitor = createMonitorSignal();

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (3)

   public get currentMedia(): Media {
      return this.images[this.index];
   }

   public get index() {
      return this._index;
   }

   public set index(value: number) {
      const next = this.getIndex(value);
      if (next === this._index) {
         return;
      }
      this._index = next;
      this.cancelCommentLoading();
      this.imageMonitor.setActive();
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

   public selectMedia(media: Media) {
      this.index = this.images.findIndex((x) => x.name === media.name);
      this.setSubArrays();
      this.imageView = true;
   }

   public setMedia(currentMedia: Media, allEntries: Media[]) {
      this.images = allEntries;
      this.imageMonitor.setActive();
      this.index = this.images.findIndex((x) => x.name === currentMedia.name);
      this.setSubArrays();
      this.changeDetection.markForCheck();
   }

   public toggleComments() {
      this.imageView = !this.imageView;
      if (!this.imageView) {
         this.loadComments();
      }
   }

   // #endregion Public Methods (6)

   // #region Private Methods (3)

   private cancelCommentLoading() {
      this.commentsSub?.unsubscribe();
      this.commentsSub = undefined;
      this.streamMonitor.reset();
   }

   private loadComments() {
      const name = this.currentMedia.name;
      this.cancelCommentLoading();

      const cached = this.commentCache.get(name);
      if (cached) {
         this.mediaComments = cached;
         return;
      }

      this.mediaComments = [];
      this.commentsSub = this.commentDataService
         .getCommentsForSavedMedia(name)
         .pipe(monitorSignal(this.streamMonitor))
         .subscribe((x) => {
            this.commentCache.set(name, x);
            if (this.currentMedia?.name === name) {
               this.mediaComments = x;
            }
            this.changeDetection.markForCheck();
         });
   }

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
