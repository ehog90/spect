import { ChangeDetectorRef, Component, ElementRef, signal, inject, viewChild } from '@angular/core';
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
import { NgxCopyPasteDirective } from 'ngx-copypaste';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Subscription } from 'rxjs';

type SwipeState = {
   x: number;
   y: number;
   dx: number;
   lastX: number;
   lastTime: number;
   velocity: number;
   axis?: 'x' | 'y';
};

const swipeMinDistance = 50;
const swipeDirectionLock = 8;
const swipeEdgeResistance = 0.3;
const swipeCommitRatio = 0.2;
const swipeFlickMinDistance = 24;
const swipeFlickVelocity = 0.4;
const swipeBackMs = 220;
const swipeOutMs = 180;
const swipeInMs = 240;
const swipeEaseOut = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
const swipeEaseIn = 'cubic-bezier(0.4, 0, 1, 1)';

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
               <button
                  type="button"
                  class="mv-nav-btn"
                  aria-label="Előző"
                  [disabled]="lowerArray.length === 0"
                  (click)="$event.stopPropagation(); changeIndex(-1)"
               >
                  <fa-icon [icon]="['fas', 'chevron-left']" />
               </button>
               <button
                  type="button"
                  class="mv-nav-btn"
                  aria-label="Következő"
                  [disabled]="upperArray.length === 0"
                  (click)="$event.stopPropagation(); changeIndex(1)"
               >
                  <fa-icon [icon]="['fas', 'chevron-right']" />
               </button>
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
         <button type="button" class="mv-btn" aria-label="Bezárás" (click)="modalRef.hide()">
            <fa-icon [icon]="['fas', 'times-circle']" />
            <span class="mv-btn-label">Bezárás</span>
         </button>

         <button
            type="button"
            class="mv-btn"
            aria-label="Letöltés"
            (click)="$event.stopPropagation(); downloadImg()"
         >
            <fa-icon [icon]="['fas', 'download']" />
            <span class="mv-btn-label">Letöltés</span>
         </button>

         <button
            type="button"
            class="mv-btn"
            aria-label="Kép URL Másolása"
            (click)="
               $event.stopPropagation(); cp.copy(); displayCopySuccessMessage(currentMedia?.resolvedUrl)
            "
         >
            <fa-icon [icon]="['fas', 'clipboard']" />
            <span class="mv-btn-label">Kép URL Másolása</span>
         </button>

         @if (imageView) {
            <button
               type="button"
               class="mv-btn mv-btn-primary"
               aria-label="Kommentek"
               (click)="$event.stopPropagation(); toggleComments()"
            >
               <fa-icon [icon]="['fas', 'comments']" />
               <span class="mv-btn-label">Kommentek</span>
            </button>
         }
         @if (!imageView) {
            <button
               type="button"
               class="mv-btn mv-btn-primary"
               aria-label="Teljes kép"
               (click)="$event.stopPropagation(); toggleComments()"
            >
               <fa-icon [icon]="['fas', 'image']" />
               <span class="mv-btn-label">Teljes kép</span>
            </button>
         }
      </div>
      <div hidden ngxCopyPaste #cp="copy">
         {{ currentMedia?.resolvedUrl }}
      </div>
      <div
         class="mv-stage"
         [class.mv-stage-plain]="!imageView"
         (click)="modalRef.hide()"
         (touchstart)="onSwipeStart($event)"
         (touchmove)="onSwipeMove($event)"
         (touchend)="onSwipeEnd($event)"
         (touchcancel)="onSwipeEnd($event)"
      >
         @if (imageView) {
            @for (media of pictureList; track media.name) {
               <div class="mv-picture" #picture>
                  @if (!animatedImagesEnabled() && media.isAnimated) {
                     <regor-still-image
                        class="mv-image still-fill"
                        [src]="mediaDataService.getSavedMediaSrc(media, false)"
                        (settled)="imageMonitor.setInactive()"
                        (click)="$event.stopPropagation()"
                     />
                  } @else {
                     <img
                        class="mv-image"
                        (load)="imageMonitor.setInactive()"
                        (error)="imageMonitor.setInactive()"
                        (click)="$event.stopPropagation()"
                        [src]="mediaDataService.getSavedMediaSrc(media, false)"
                     />
                  }
               </div>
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
      FaIconComponent,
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
   private swipe: SwipeState | null = null;
   private swipeOffset = 0;
   private swipeBusy = false;
   private readonly picture = viewChild<ElementRef<HTMLElement>>('picture');
   public readonly imageMonitor = createMonitorSignal();

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (3)

   public get currentMedia(): Media {
      return this.images[this.index];
   }

   public get pictureList(): Media[] {
      return this.currentMedia ? [this.currentMedia] : [];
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

   /** Horizontal swipe on the picture follows the finger, then slides to the previous/next image. */
   public onSwipeStart(event: TouchEvent) {
      const touch = event.touches.length === 1 ? event.touches[0] : undefined;
      this.swipe =
         touch && this.imageView && !this.swipeBusy
            ? {
                 x: touch.clientX,
                 y: touch.clientY,
                 dx: 0,
                 lastX: touch.clientX,
                 lastTime: event.timeStamp,
                 velocity: 0,
              }
            : null;
   }

   public onSwipeMove(event: TouchEvent) {
      const swipe = this.swipe;
      const touch = event.touches[0];
      if (!swipe || !touch) {
         return;
      }
      const dx = touch.clientX - swipe.x;
      const dy = touch.clientY - swipe.y;
      if (!swipe.axis) {
         if (Math.max(Math.abs(dx), Math.abs(dy)) < swipeDirectionLock) {
            return;
         }
         swipe.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      }
      if (swipe.axis !== 'x') {
         return;
      }
      const elapsed = event.timeStamp - swipe.lastTime;
      if (elapsed > 0) {
         swipe.velocity = (touch.clientX - swipe.lastX) / elapsed;
      }
      swipe.lastX = touch.clientX;
      swipe.lastTime = event.timeStamp;
      swipe.dx = dx;

      const blocked = (dx < 0 && !this.hasNext) || (dx > 0 && !this.hasPrev);
      this.setPictureOffset(blocked ? dx * swipeEdgeResistance : dx);
   }

   public onSwipeEnd(event: TouchEvent) {
      const swipe = this.swipe;
      this.swipe = null;
      if (!swipe || swipe.axis !== 'x') {
         return;
      }
      const dx = swipe.dx;
      const direction = dx < 0 ? 1 : -1;
      const canMove = direction > 0 ? this.hasNext : this.hasPrev;
      const width = this.picture()?.nativeElement.offsetWidth ?? 0;
      const far = Math.abs(dx) > Math.max(swipeMinDistance, width * swipeCommitRatio);
      const flick =
         Math.abs(dx) > swipeFlickMinDistance &&
         Math.abs(swipe.velocity) > swipeFlickVelocity &&
         Math.sign(swipe.velocity) === Math.sign(dx);
      const from = this.swipeOffset;

      if (event.type === 'touchend' && canMove && (far || flick)) {
         this.slideOut(from, direction, width);
      } else {
         this.springBack(from);
      }
   }

   private get hasPrev(): boolean {
      return this.index > 0;
   }

   private get hasNext(): boolean {
      return this.index < this.images.length - 1;
   }

   private setPictureOffset(offset: number) {
      this.swipeOffset = offset;
      const el = this.picture()?.nativeElement;
      if (el) {
         el.style.transform = `translateX(${offset}px)`;
      }
   }

   private springBack(from: number) {
      this.swipeOffset = 0;
      const el = this.picture()?.nativeElement;
      if (el) {
         el.style.transform = '';
         el.animate([{ transform: `translateX(${from}px)` }, { transform: 'translateX(0px)' }], {
            duration: this.motion(swipeBackMs),
            easing: swipeEaseOut,
         });
      }
   }

   private slideOut(from: number, direction: 1 | -1, width: number) {
      const el = this.picture()?.nativeElement;
      this.swipeOffset = 0;
      this.swipeBusy = true;
      if (!el) {
         this.showNeighbour(direction, width);
         return;
      }
      el.style.transform = '';
      const out = el.animate(
         [{ transform: `translateX(${from}px)` }, { transform: `translateX(${-direction * width}px)` }],
         { duration: this.motion(swipeOutMs), easing: swipeEaseIn },
      );
      out.onfinish = () => this.showNeighbour(direction, width);
   }

   private showNeighbour(direction: 1 | -1, width: number) {
      this.changeIndex(direction);
      this.changeDetection.detectChanges();
      const next = this.picture()?.nativeElement;
      if (next) {
         next.animate(
            [{ transform: `translateX(${direction * width}px)` }, { transform: 'translateX(0px)' }],
            {
               duration: this.motion(swipeInMs),
               easing: swipeEaseOut,
            },
         );
      }
      this.swipeBusy = false;
   }

   private motion(ms: number): number {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms;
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
