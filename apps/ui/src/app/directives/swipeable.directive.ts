import { Directive, ElementRef, EventEmitter, Input, OnInit, OnDestroy, Output, inject } from '@angular/core';
import { CommentGestureService } from '@components/comment/comment-gesture.service';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';

export interface SwipeAction {
   direction: 'left' | 'right';
   distance: number;
   velocity: number;
}

export interface SwipeIndicator {
   leftLabel: string;
   rightLabel: string;
   onSwipeLeft: () => void;
   onSwipeRight: () => void;
}

@UntilDestroy()
@Directive({
   selector: '[regorSwipeable]',
   standalone: true,
   providers: [CommentGestureService],
})
export class SwipeableDirective implements OnInit, OnDestroy {
   private readonly gestureService = inject(CommentGestureService);
   private readonly elementRef = inject(ElementRef);

   @Input() regorSwipeable: SwipeIndicator | null = null;
   @Output() swipeProgress = new EventEmitter<{ progress: number; direction: 'left' | 'right' | null }>();

   private isSwipeActive = false;
   private outsideClickListener: ((event: Event) => void) | null = null;

   ngOnInit(): void {
      if (!this.regorSwipeable) return;

      const element = this.elementRef.nativeElement;
      this.gestureService.attachToElement(element);

      this.gestureService
         .getSwipeEvents()
         .pipe(untilDestroyed(this))
         .subscribe((event) => {
            if (event.direction === 'left') {
               this.regorSwipeable?.onSwipeLeft();
            } else if (event.direction === 'right') {
               this.regorSwipeable?.onSwipeRight();
            }
            this.resetProgress();
         });

      this.gestureService
         .getSwipeProgress()
         .pipe(untilDestroyed(this))
         .subscribe((event) => {
            const wasActive = this.isSwipeActive;
            this.isSwipeActive = event.progress > 0;

            if (this.isSwipeActive && !wasActive) {
               this.attachOutsideClearListener();
            } else if (!this.isSwipeActive && wasActive) {
               this.detachOutsideClearListener();
            }

            this.swipeProgress.emit({
               progress: event.progress,
               direction: event.direction,
            });
         });
   }

   ngOnDestroy(): void {
      this.detachOutsideClearListener();
      this.gestureService.destroy();
   }

   private resetProgress(): void {
      setTimeout(() => {
         this.swipeProgress.emit({
            progress: 0,
            direction: null,
         });
      }, 300);
   }

   private attachOutsideClearListener(): void {
      this.outsideClickListener = (event: Event) => {
         const target = event.target as Node;
         if (!this.elementRef.nativeElement.contains(target)) {
            this.gestureService.resetProgress();
         }
      };
      document.addEventListener('pointerdown', this.outsideClickListener, { capture: true, passive: true });
   }

   private detachOutsideClearListener(): void {
      if (this.outsideClickListener) {
         document.removeEventListener('pointerdown', this.outsideClickListener, true);
         this.outsideClickListener = null;
      }
   }
}
