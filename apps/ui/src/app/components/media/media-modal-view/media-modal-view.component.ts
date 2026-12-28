import {
   ChangeDetectorRef,
   Component,
   DestroyRef,
   ElementRef,
   signal,
   inject,
   viewChild,
} from '@angular/core';
import { Comment } from '@app/types/comment.type';
import { ImageSize, Media } from '@app/types/media.type';
import { BackendService } from '@services/backend.service';
import { CommentDataService } from '@services/data/comment-data.service';
import { MediaDataService } from '@services/data/media-data.service';
import { Store } from '@ngxs/store';
import { SettingsState } from '@app/store/settings/settings.state';
import { RegorModalRef } from '@app/overlays/modal-ref';
import { ToastService } from '@services/toast.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { MediaItemComponent } from '../media-item/media-item.component';
import { CommentComponent } from '../../comment/comment.component';
import { StillImageComponent } from '../../still-image/still-image.component';
import { NgxCopyPasteDirective } from 'ngx-copypaste';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ZoomPanDirective } from '@app/directives/zoom-pan.directive';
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
/** Keep in sync with the large-screen breakpoint of the xl modal. */
const wideQuery = '(min-width: 1200px)';
/** A picture is "tall" when fitting it whole would use less than 1/factor of the stage width. */
const tallImageFactor = 2.5;

@Component({
   selector: 'regor-media-modal-view',
   template: `
      <div class="mv-layout">
         <div class="mv-main">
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

               @if (!wide()) {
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
                  } @else {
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
               }
            </div>
            <div hidden ngxCopyPaste #cp="copy">
               {{ currentMedia?.resolvedUrl }}
            </div>
            @if (showImage) {
               <div
                  #stage
                  class="mv-stage"
                  (click)="onStageClick()"
                  (touchstart)="onSwipeStart($event)"
                  (touchmove)="onSwipeMove($event)"
                  (touchend)="onSwipeEnd($event)"
                  (touchcancel)="onSwipeEnd($event)"
               >
                  @for (media of pictureList; track media.name) {
                     <div
                        class="mv-picture"
                        [class.mv-picture-tall]="tall()"
                        [regorZoomPan]="naturalSize()"
                        #picture
                     >
                        @if (!animatedImagesEnabled() && media.isAnimated) {
                           <regor-still-image
                              class="mv-image"
                              [class.still-fill]="!tall()"
                              [class.still-contain]="tall()"
                              [style.max-width.px]="tall() ? naturalSize()?.width : null"
                              [src]="mediaDataService.getSavedMediaSrc(media, false)"
                              (settled)="onImageSettled($event)"
                              (click)="$event.stopPropagation()"
                           />
                        } @else {
                           <img
                              class="mv-image"
                              [style.max-width.px]="tall() ? naturalSize()?.width : null"
                              (load)="onImageLoad($event)"
                              (error)="onImageSettled(null)"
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
                  @if (zoomPan(); as zoom) {
                     <div
                        class="mv-zoom"
                        [class.mv-zoom-active]="zoom.zoomed()"
                        (click)="$event.stopPropagation()"
                        (touchstart)="$event.stopPropagation()"
                     >
                        <button
                           type="button"
                           class="mv-zoom-btn"
                           aria-label="Kicsinyítés"
                           title="Kicsinyítés"
                           [disabled]="!zoom.zoomed()"
                           (click)="zoom.zoomBy(1 / zoomStep)"
                        >
                           <fa-icon [icon]="['fas', 'minus']" />
                        </button>
                        <button
                           type="button"
                           class="mv-zoom-btn mv-zoom-level"
                           aria-label="Eredeti méret"
                           title="Eredeti méret"
                           [disabled]="!zoom.zoomed()"
                           (click)="zoom.reset()"
                        >
                           {{ zoom.percent() }}%
                        </button>
                        <button
                           type="button"
                           class="mv-zoom-btn"
                           aria-label="Nagyítás"
                           title="Nagyítás"
                           (click)="zoom.zoomBy(zoomStep)"
                        >
                           <fa-icon [icon]="['fas', 'plus']" />
                        </button>
                     </div>
                  }
               </div>
            }
         </div>
         @if (showComments) {
            <aside class="mv-side" [class.mv-side-split]="wide()">
               @if (wide()) {
                  <h3 class="mv-side-title">
                     <fa-icon [icon]="['fas', 'comments']" />
                     Kommentek
                  </h3>
               }
               <div
                  class="mv-comments"
                  [class.mv-loading]="streamMonitor().isActive || (wide() && !mediaComments.length)"
               >
                  @if (streamMonitor().isActive) {
                     <div class="mv-spinner" role="status" aria-label="Kommentek betöltése"></div>
                  } @else {
                     @for (comment of mediaComments; track comment) {
                        <regor-comment [comment]="comment" />
                     } @empty {
                        @if (wide()) {
                           <p class="mv-empty">Ehhez a képhez még nincs komment.</p>
                        }
                     }
                  }
               </div>
            </aside>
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
      ZoomPanDirective,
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
   private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
   public readonly zoomPan = viewChild(ZoomPanDirective);
   public readonly zoomStep = 1.5;
   public readonly imageMonitor = createMonitorSignal();

   private readonly wideMedia = window.matchMedia(wideQuery);
   /** Large screens show the picture and its comments side by side. */
   public readonly wide = signal(this.wideMedia.matches);
   /** Very tall pictures are shown at the stage's width and scrolled, instead of shrunk to a sliver. */
   public readonly tall = signal(false);
   public readonly naturalSize = signal<ImageSize | null>(null);

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {
      const onWideChange = (event: MediaQueryListEvent) => {
         this.wide.set(event.matches);
         if (event.matches) {
            this.loadComments();
         }
         this.changeDetection.markForCheck();
      };
      this.wideMedia.addEventListener('change', onWideChange);
      inject(DestroyRef).onDestroy(() => this.wideMedia.removeEventListener('change', onWideChange));
   }

   // #endregion Constructors (1)

   // #region Public Accessors (5)

   public get showImage(): boolean {
      return this.imageView || this.wide();
   }

   public get showComments(): boolean {
      return !this.imageView || this.wide();
   }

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
      this.tall.set(false);
      this.naturalSize.set(null);
   }

   // #endregion Public Accessors (5)

   // #region Public Methods (6)

   public changeIndex(by: number) {
      this.imageView = true;
      this.index += by;
      this.changeDetection.markForCheck();
      this.setSubArrays();
      this.loadCommentsIfShown();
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

   public onImageLoad(event: Event) {
      const image = event.target as HTMLImageElement;
      this.onImageSettled({ width: image.naturalWidth, height: image.naturalHeight });
   }

   public onImageSettled(size: ImageSize | null) {
      this.imageMonitor.setInactive();
      this.naturalSize.set(size);
      const stage = this.stage()?.nativeElement;
      if (!size || !size.width || !stage?.clientWidth) {
         this.tall.set(false);
         return;
      }
      this.tall.set(size.height / size.width > (stage.clientHeight / stage.clientWidth) * tallImageFactor);
   }

   /** A click beside the picture closes the viewer, unless it ends a drag or the picture is zoomed. */
   public onStageClick() {
      const zoom = this.zoomPan();
      if (!zoom?.zoomed() && !zoom?.dragged) {
         this.modalRef.hide();
      }
   }

   public selectMedia(media: Media) {
      this.index = this.images.findIndex((x) => x.name === media.name);
      this.setSubArrays();
      this.imageView = true;
      this.loadCommentsIfShown();
   }

   public setMedia(currentMedia: Media, allEntries: Media[]) {
      this.images = allEntries;
      this.imageMonitor.setActive();
      this.index = this.images.findIndex((x) => x.name === currentMedia.name);
      this.setSubArrays();
      this.loadCommentsIfShown();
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
      // A second finger turns the swipe into a pinch.
      if (!touch && this.swipeOffset) {
         this.springBack(this.swipeOffset);
      }
      this.swipe =
         touch && this.showImage && !this.swipeBusy && !this.zoomPan()?.zoomed()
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

   private loadCommentsIfShown() {
      if (this.showComments && this.currentMedia) {
         this.loadComments();
      }
   }

   private loadComments() {
      const name = this.currentMedia?.name;
      if (!name) {
         return;
      }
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
      this.upperArray = this.images.slice(this.getIndex(this.index + 1, true), upper);
      const lower = this.getIndex(this.index - count, true);
      this.lowerArray = this.images.slice(lower, this.getIndex(this.index, true));
   }

   // #endregion Private Methods (2)
}
