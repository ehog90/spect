import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import Hammer from 'hammerjs';

export interface SwipeEvent {
   direction: 'left' | 'right';
   distance: number;
   velocity: number;
   progress: number;
}

export interface SwipeProgressEvent {
   direction: 'left' | 'right' | null;
   progress: number;
   deltaX: number;
}

@Injectable()
export class CommentGestureService {
   private swipe$ = new Subject<SwipeEvent>();
   private swipeProgress$ = new Subject<SwipeProgressEvent>();
   private hammer: any = null;

   readonly SWIPE_THRESHOLD = 100;
   readonly MAX_SWIPE_DISTANCE = 300;

   getSwipeEvents() {
      return this.swipe$.asObservable();
   }

   getSwipeProgress() {
      return this.swipeProgress$.asObservable();
   }

   attachToElement(element: HTMLElement): void {
      this.hammer = new Hammer.Manager(element, {
         recognizers: [
            [Hammer.Pan, { direction: Hammer.DIRECTION_HORIZONTAL, threshold: 0 }],
         ],
      });

      this.hammer.on('pan', (e) => this.onPan(e));
      this.hammer.on('panend', (e) => this.onPanEnd(e));
   }

   detachFromElement(): void {
      if (this.hammer) {
         this.hammer.destroy();
         this.hammer = null;
      }
   }

   private onPan(e: HammerInput): void {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
         return;
      }

      const direction = e.deltaX > 0 ? 'right' : 'left';
      const progress = Math.min(Math.abs(e.deltaX) / this.MAX_SWIPE_DISTANCE, 1);

      this.swipeProgress$.next({
         direction: direction as 'left' | 'right',
         progress,
         deltaX: e.deltaX,
      });
   }

   private onPanEnd(e: HammerInput): void {
      const distance = Math.abs(e.deltaX);
      const velocity = Math.abs(e.velocityX ?? e.velocity);

      if (distance > this.SWIPE_THRESHOLD || (distance > 60 && velocity > 0.5)) {
         const direction = e.deltaX > 0 ? 'right' : 'left';
         this.swipe$.next({
            direction: direction as 'left' | 'right',
            distance,
            velocity,
            progress: 1,
         });
      }

      this.swipeProgress$.next({ direction: null, progress: 0, deltaX: 0 });
   }

   private onSwipe(_e: HammerInput): void {}

   destroy(): void {
      this.detachFromElement();
      this.swipe$.complete();
      this.swipeProgress$.complete();
   }

   resetProgress(): void {
      this.swipeProgress$.next({ direction: null, progress: 0, deltaX: 0 });
   }
}

