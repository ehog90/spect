import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';
import { ANIMATION_EASING, ANIMATION_MS, prefersReducedMotion } from '@helpers/motion';

const ANIMATION_ID = 'regor-flip';
const MIN_DELTA_PX = 0.5;

type Point = { x: number; y: number };

/**
 * Animates direct children (identified by a `data-flip-id` attribute) to their new position whenever the list is
 * re-ordered, grows or shrinks (FLIP technique), so a re-sorted list glides instead of jumping. Items are matched by
 * their id, which keeps tracking an item across re-orders. Interrupted animations continue from where the item
 * visually is.
 */
@Directive({
   selector: '[regorFlipList]',
})
export class FlipListDirective {
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
   private positions = new Map<string, Point>();

   constructor() {
      if (getComputedStyle(this.host).position === 'static') {
         // offsetLeft/offsetTop are read relative to the host
         this.host.style.position = 'relative';
      }
      const mutations = new MutationObserver(() => this.flip());
      mutations.observe(this.host, { childList: true });
      // layout changes that are not caused by a re-order (e.g. window resize) only refresh the baseline
      const resizes = new ResizeObserver(() => {
         if (!this.items().some((item) => this.runningAnimations(item).length)) {
            this.remember();
         }
      });
      resizes.observe(this.host);
      inject(DestroyRef).onDestroy(() => {
         mutations.disconnect();
         resizes.disconnect();
      });
   }

   private items() {
      return Array.from(this.host.children).filter(
         (child): child is HTMLElement => child instanceof HTMLElement && !!child.dataset['flipId'],
      );
   }

   private runningAnimations(item: HTMLElement) {
      return item.getAnimations().filter((animation) => animation.id === ANIMATION_ID);
   }

   private remember() {
      this.positions = new Map(
         this.items().map((item) => [item.dataset['flipId']!, this.naturalPosition(item)]),
      );
   }

   private naturalPosition(item: HTMLElement): Point {
      return { x: item.offsetLeft, y: item.offsetTop };
   }

   private flip() {
      const items = this.items();
      const hostRect = this.host.getBoundingClientRect();
      const visual = new Map<string, Point>();

      items.forEach((item) => {
         const running = this.runningAnimations(item);
         if (running.length) {
            const rect = item.getBoundingClientRect();
            visual.set(item.dataset['flipId']!, { x: rect.left - hostRect.left, y: rect.top - hostRect.top });
            running.forEach((animation) => animation.cancel());
         }
      });

      const animate = !prefersReducedMotion();
      const next = new Map<string, Point>();
      items.forEach((item) => {
         const id = item.dataset['flipId']!;
         const current = this.naturalPosition(item);
         const previous = visual.get(id) ?? this.positions.get(id);
         next.set(id, current);
         if (!animate || !previous) {
            return;
         }
         const dx = previous.x - current.x;
         const dy = previous.y - current.y;
         if (Math.abs(dx) < MIN_DELTA_PX && Math.abs(dy) < MIN_DELTA_PX) {
            return;
         }
         item.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], {
            id: ANIMATION_ID,
            duration: ANIMATION_MS,
            easing: ANIMATION_EASING,
         });
      });
      this.positions = next;
   }
}
