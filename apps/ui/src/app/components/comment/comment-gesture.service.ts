import { Injectable, inject } from '@angular/core';
import { NgZone } from '@angular/core';
import { Subject } from 'rxjs';

export interface SwipeEvent {
   direction: 'left' | 'right';
   distance: number;
   velocity: number;
}

@Injectable()
export class CommentGestureService {
   private readonly ngZone = inject(NgZone);
   private swipe$ = new Subject<SwipeEvent>();

   private touchStartX = 0;
   private touchStartY = 0;
   private touchStartTime = 0;
   private isVerticalScroll = false;

   readonly SWIPE_THRESHOLD = 50;
   readonly SWIPE_MIN_VELOCITY = 0.3;

   getSwipeEvents() {
      return this.swipe$.asObservable();
   }

   attachToElement(element: HTMLElement): void {
      this.ngZone.runOutsideAngular(() => {
         element.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: true });
         element.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: true });
         element.addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: true });
      });
   }

   detachFromElement(element: HTMLElement): void {
      element.removeEventListener('touchstart', this.onTouchStart);
      element.removeEventListener('touchmove', this.onTouchMove);
      element.removeEventListener('touchend', this.onTouchEnd);
   }

   private onTouchStart = (e: TouchEvent): void => {
      const touch = e.touches[0];
      this.touchStartX = touch.clientX;
      this.touchStartY = touch.clientY;
      this.touchStartTime = Date.now();
      this.isVerticalScroll = false;
   };

   private onTouchMove = (e: TouchEvent): void => {
      const touch = e.touches[0];
      const deltaY = Math.abs(touch.clientY - this.touchStartY);
      const deltaX = Math.abs(touch.clientX - this.touchStartX);

      if (deltaY > deltaX) {
         this.isVerticalScroll = true;
      }
   };

   private onTouchEnd = (e: TouchEvent): void => {
      if (this.isVerticalScroll) {
         return;
      }

      const touch = e.changedTouches[0];
      const deltaX = touch.clientX - this.touchStartX;
      const deltaTime = Date.now() - this.touchStartTime;
      const velocity = Math.abs(deltaX) / (deltaTime || 1);

      if (Math.abs(deltaX) > this.SWIPE_THRESHOLD && velocity > this.SWIPE_MIN_VELOCITY) {
         const direction = deltaX > 0 ? 'right' : 'left';
         this.ngZone.run(() => {
            this.swipe$.next({
               direction: direction as 'left' | 'right',
               distance: Math.abs(deltaX),
               velocity,
            });
         });
      }
   };

   destroy(): void {
      this.swipe$.complete();
   }
}
