import { Injectable } from '@angular/core';
import { computeOverlayPosition, OverlayPlacement } from './overlay-position';

export interface OverlayHandle {
   /** The body-attached host element to render overlay content into. */
   readonly hostEl: HTMLElement;
   /** Reposition the overlay against an anchor element. Call after content is rendered/sized. */
   position(anchor: HTMLElement, placement: OverlayPlacement, offset?: number): void;
   /** Remove the overlay host from the DOM. */
   destroy(): void;
}

/**
 * Minimal, self-contained overlay host: creates a fixed-position `<div>` on `document.body`,
 * positions it against an anchor via {@link computeOverlayPosition}, and tears it down.
 * Rendering content into `hostEl` (text or an Angular embedded view) is the caller's job.
 * This is the in-house equivalent of a CDK overlay — no @angular/cdk, no Bootstrap.
 */
@Injectable({ providedIn: 'root' })
export class OverlayService {
   public create(className = ''): OverlayHandle {
      const hostEl = document.createElement('div');
      hostEl.className = className;
      hostEl.style.position = 'fixed';
      hostEl.style.top = '0';
      hostEl.style.left = '0';
      hostEl.style.margin = '0';
      // start off-screen until positioned, to avoid a flash in the top-left corner
      hostEl.style.transform = 'translate(-9999px, -9999px)';
      document.body.appendChild(hostEl);

      const position = (anchor: HTMLElement, placement: OverlayPlacement, offset = 8): void => {
         const anchorRect = anchor.getBoundingClientRect();
         const rect = hostEl.getBoundingClientRect();
         const result = computeOverlayPosition(
            anchorRect,
            { width: rect.width, height: rect.height },
            placement,
            { offset },
         );
         hostEl.style.transform = `translate(${Math.round(result.left)}px, ${Math.round(result.top)}px)`;
         hostEl.dataset['placement'] = result.placement;
         hostEl.style.setProperty('--regor-arrow-offset', `${Math.round(result.arrowOffset)}px`);
      };

      const destroy = (): void => {
         hostEl.remove();
      };

      return { hostEl, position, destroy };
   }
}
