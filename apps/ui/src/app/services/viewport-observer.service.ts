import { Injectable, inject } from '@angular/core';
import { AppScrollService } from './app-scroll.service';

/** One shared IntersectionObserver that fires a callback once per element when it nears the viewport. */
@Injectable({ providedIn: 'root' })
export class ViewportObserverService {
   private readonly callbacks = new Map<Element, () => void>();
   // The root is the page's scroll container: with the viewport as root, `rootMargin` would not reach past
   // `#content`'s clipping edge, so nothing below the fold would be picked up early.
   private readonly observer =
      typeof IntersectionObserver === 'undefined'
         ? null
         : new IntersectionObserver((entries) => this.handle(entries), {
              root: inject(AppScrollService).observerRoot,
              rootMargin: '300px 0px',
           });

   /** Returns a function that cancels the pending observation, or nothing if the callback already ran. */
   public whenNearViewport(element: Element, callback: () => void): (() => void) | undefined {
      if (!this.observer) {
         callback();
         return undefined;
      }
      this.callbacks.set(element, callback);
      this.observer.observe(element);
      return () => this.release(element);
   }

   private handle(entries: IntersectionObserverEntry[]): void {
      for (const entry of entries) {
         if (!entry.isIntersecting) {
            continue;
         }
         const callback = this.callbacks.get(entry.target);
         this.release(entry.target);
         callback?.();
      }
   }

   private release(element: Element): void {
      this.callbacks.delete(element);
      this.observer?.unobserve(element);
   }
}
