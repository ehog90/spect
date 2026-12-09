import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

export type SwipeEvent = {
   direction: 'left' | 'right';
   distance: number;
   velocity: number;
   progress: number;
};

export type SwipeProgressEvent = {
   direction: 'left' | 'right' | null;
   progress: number;
   deltaX: number;
};

type Tracking = {
   pointerId: number;
   startX: number;
   startY: number;
   lastX: number;
   lastTime: number;
   velocityX: number;
   locked: boolean;
};

/**
 * Horizontal swipe recognizer on native pointer events. Touch and pen only, so a mouse drag keeps selecting text, and
 * nothing sets `user-select`. The axis locks after a small slop; vertical scrolling and text selection win over a swipe.
 */
@Injectable()
export class CommentGestureService {
   private readonly swipe$ = new Subject<SwipeEvent>();
   private readonly swipeProgress$ = new Subject<SwipeProgressEvent>();
   private element: HTMLElement | null = null;
   private tracking: Tracking | null = null;

   readonly SWIPE_THRESHOLD = 90;
   readonly FLICK_DISTANCE = 40;
   readonly FLICK_VELOCITY = 0.5;
   readonly MAX_SWIPE_DISTANCE = 300;
   private readonly SLOP = 10;
   private readonly EDGE_GUARD = 24;

   getSwipeEvents() {
      return this.swipe$.asObservable();
   }

   getSwipeProgress() {
      return this.swipeProgress$.asObservable();
   }

   attachToElement(element: HTMLElement): void {
      this.detachFromElement();
      this.element = element;
      // Vertical scrolling stays native; horizontal movement is delivered to us instead of panning the page.
      element.style.touchAction = 'pan-y';
      element.addEventListener('pointerdown', this.onDown, { passive: true });
      element.addEventListener('pointermove', this.onMove, { passive: true });
      element.addEventListener('pointerup', this.onUp, { passive: true });
      element.addEventListener('pointercancel', this.onCancel, { passive: true });
   }

   detachFromElement(): void {
      const element = this.element;
      if (!element) return;
      element.removeEventListener('pointerdown', this.onDown);
      element.removeEventListener('pointermove', this.onMove);
      element.removeEventListener('pointerup', this.onUp);
      element.removeEventListener('pointercancel', this.onCancel);
      element.style.touchAction = '';
      this.element = null;
      this.tracking = null;
   }

   destroy(): void {
      this.detachFromElement();
      this.swipe$.complete();
      this.swipeProgress$.complete();
   }

   resetProgress(): void {
      this.swipeProgress$.next({ direction: null, progress: 0, deltaX: 0 });
   }

   private readonly onDown = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse' || !e.isPrimary || this.tracking) return;
      // Leave the OS back/forward edge gesture alone.
      if (e.clientX < this.EDGE_GUARD || e.clientX > window.innerWidth - this.EDGE_GUARD) return;
      this.tracking = {
         pointerId: e.pointerId,
         startX: e.clientX,
         startY: e.clientY,
         lastX: e.clientX,
         lastTime: e.timeStamp,
         velocityX: 0,
         locked: false,
      };
   };

   private readonly onMove = (e: PointerEvent): void => {
      const t = this.tracking;
      if (!t || e.pointerId !== t.pointerId) return;

      const dx = e.clientX - t.startX;
      const dy = e.clientY - t.startY;

      if (!t.locked) {
         if (this.hasSelection()) return this.abort();
         if (Math.abs(dy) > this.SLOP && Math.abs(dy) > Math.abs(dx)) return this.abort();
         if (Math.abs(dx) < this.SLOP || Math.abs(dx) < Math.abs(dy) * 1.5) return;
         t.locked = true;
         try {
            this.element?.setPointerCapture(e.pointerId);
         } catch {
            // Capture is a nicety; the swipe still works without it.
         }
      }

      const dt = e.timeStamp - t.lastTime;
      if (dt > 0) {
         t.velocityX = 0.8 * t.velocityX + 0.2 * ((e.clientX - t.lastX) / dt);
      }
      t.lastX = e.clientX;
      t.lastTime = e.timeStamp;

      // The slop is not counted, so the card starts moving from zero, with a little resistance past the threshold.
      const effective = Math.sign(dx) * (Math.abs(dx) - this.SLOP);
      const progress = Math.min(Math.abs(effective) / this.MAX_SWIPE_DISTANCE, 1);
      this.swipeProgress$.next({ direction: dx > 0 ? 'right' : 'left', progress, deltaX: effective });
   };

   private readonly onUp = (e: PointerEvent): void => {
      const t = this.tracking;
      if (!t || e.pointerId !== t.pointerId) return;
      this.tracking = null;
      if (!t.locked) return;

      const dx = e.clientX - t.startX;
      const distance = Math.abs(dx) - this.SLOP;
      const velocity = Math.abs(t.velocityX);
      // A flick must keep going the way it started, so a reversal at the end cancels.
      const flick = distance > this.FLICK_DISTANCE && velocity > this.FLICK_VELOCITY && Math.sign(t.velocityX) === Math.sign(dx);

      if (distance > this.SWIPE_THRESHOLD || flick) {
         this.swipe$.next({ direction: dx > 0 ? 'right' : 'left', distance, velocity, progress: 1 });
      }
      this.resetProgress();
   };

   private readonly onCancel = (e: PointerEvent): void => {
      if (this.tracking && e.pointerId === this.tracking.pointerId) this.abort();
   };

   private abort(): void {
      const wasLocked = this.tracking?.locked ?? false;
      this.tracking = null;
      if (wasLocked) this.resetProgress();
   }

   private hasSelection(): boolean {
      const selection = window.getSelection();
      return !!selection && !selection.isCollapsed && !!this.element && this.element.contains(selection.anchorNode);
   }
}
