import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';
import { ANIMATION_EASING, ANIMATION_MS, prefersReducedMotion } from '@helpers/motion';

const ANIMATION_ID = 'regor-animate-height';
const MIN_DELTA_PX = 1;

/**
 * Animates the element's height when its content is added or removed, so the following siblings glide to their new
 * position instead of jumping. The element must use `box-sizing: border-box`.
 */
@Directive({
   selector: '[regorAnimateHeight]',
})
export class AnimateHeightDirective {
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
   private lastHeight = 0;

   constructor() {
      const mutations = new MutationObserver(() => this.onContentChange());
      mutations.observe(this.host, { childList: true, subtree: true });
      // refreshes the baseline (initial render, window resize); ignored while our own animation resizes the host
      const resizes = new ResizeObserver(() => {
         if (!this.running().length) {
            this.lastHeight = this.host.getBoundingClientRect().height;
         }
      });
      resizes.observe(this.host);
      inject(DestroyRef).onDestroy(() => {
         mutations.disconnect();
         resizes.disconnect();
      });
   }

   private running() {
      return this.host.getAnimations().filter((animation) => animation.id === ANIMATION_ID);
   }

   private onContentChange() {
      const running = this.running();
      const from = running.length ? this.host.getBoundingClientRect().height : this.lastHeight;
      running.forEach((animation) => animation.cancel());
      const to = this.host.getBoundingClientRect().height;
      this.lastHeight = to;
      if (!from || prefersReducedMotion() || Math.abs(from - to) < MIN_DELTA_PX) {
         return;
      }
      this.host.animate(
         [
            { height: `${from}px`, overflow: 'hidden' },
            { height: `${to}px`, overflow: 'hidden' },
         ],
         { id: ANIMATION_ID, duration: ANIMATION_MS, easing: ANIMATION_EASING },
      );
   }
}
