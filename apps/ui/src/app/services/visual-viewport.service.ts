import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/** How much the visible area has to shrink (px) before it counts as an on-screen keyboard, not a toolbar. */
const KEYBOARD_MIN_HEIGHT = 150;

/**
 * Keeps the app shell inside the part of the screen the user can actually see.
 *
 * iOS Safari does not shrink the layout viewport when the on-screen keyboard opens: fixed elements stay sized to the
 * whole screen, so the bottom of the page (the chat composer) ends up behind the keyboard, and Safari pans the page
 * to reveal the focused field, pushing the header off the top. The visual viewport is what is really visible, so its
 * top and height go to `<html>` as `--vv-top` and `--vv-height`, and the shell (header, sidebar, `#content`) is laid
 * out from them. Android Chrome resizes the layout itself (`interactive-widget=resizes-content` in index.html); the
 * values then simply match it.
 */
@Injectable({ providedIn: 'root' })
export class VisualViewportService {
   private readonly open = signal(false);
   /** An on-screen keyboard covers part of the screen. */
   public readonly keyboardOpen = this.open.asReadonly();

   /** The tallest visible height seen at the current width: the screen without a keyboard. */
   private fullHeight = 0;
   private width = 0;

   constructor() {
      const vv = typeof window === 'undefined' ? undefined : window.visualViewport;
      if (!vv) return;

      const sync = () => this.sync(vv);
      vv.addEventListener('resize', sync);
      vv.addEventListener('scroll', sync);
      inject(DestroyRef).onDestroy(() => {
         vv.removeEventListener('resize', sync);
         vv.removeEventListener('scroll', sync);
      });
      sync();
   }

   private sync(vv: VisualViewport): void {
      const root = document.documentElement.style;

      // Pinch zoom also shrinks the visual viewport; the shell must keep its size then, so fall back to the CSS.
      if (Math.abs(vv.scale - 1) > 0.01) {
         root.removeProperty('--vv-top');
         root.removeProperty('--vv-height');
         this.open.set(false);
         return;
      }

      // A new width is a rotation or a resized window: start measuring the full height again.
      if (vv.width !== this.width) {
         this.width = vv.width;
         this.fullHeight = vv.height;
      } else {
         this.fullHeight = Math.max(this.fullHeight, vv.height);
      }

      root.setProperty('--vv-top', `${vv.offsetTop}px`);
      root.setProperty('--vv-height', `${vv.height}px`);

      const open = this.fullHeight - vv.height > KEYBOARD_MIN_HEIGHT;
      if (this.open() && !open) {
         // iOS sometimes leaves the document scrolled by the pan once the keyboard has gone.
         window.scrollTo(0, 0);
      }
      this.open.set(open);
   }
}
