import { ViewportScroller } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { fromEvent, Observable } from 'rxjs';

/** Id of the app shell's scroll container (`<main id="content">` in app.component.html). */
export const APP_SCROLL_ID = 'content';

/**
 * The page scrolls inside the app shell's content area, not the window, so the scrollbar starts below the
 * header. Everything that used to read or drive `window` scrolling goes through here instead.
 */
@Injectable({ providedIn: 'root' })
export class AppScrollService {
   // #region Public Getters And Setters (4)

   /** The scroll container; the document scroller when the shell is not rendered (tests, early bootstrap). */
   public get element(): HTMLElement {
      return (
         document.getElementById(APP_SCROLL_ID) ?? (document.scrollingElement as HTMLElement | null) ?? document.body
      );
   }

   /** `root` for IntersectionObservers that track "near the visible page" (null = the viewport). */
   public get observerRoot(): HTMLElement | null {
      return this.isShell(this.element) ? this.element : null;
   }

   public get scrollTop(): number {
      return this.element.scrollTop;
   }

   /** Height of the visible part of the page, below the header. */
   public get viewportHeight(): number {
      return this.element.clientHeight;
   }

   // #endregion Public Getters And Setters (4)

   // #region Public Methods (5)

   /** Whether the visible part of the page reaches within `threshold` px of the end. */
   public isNearBottom(threshold: number): boolean {
      const el = this.element;
      return el.clientHeight + el.scrollTop >= el.scrollHeight - threshold;
   }

   /** Distance of `el` from the top of the scrollable content (what virtualizers call the scroll margin). */
   public offsetTop(el: Element): number {
      const container = this.element;
      const containerTop = this.isShell(container) ? container.getBoundingClientRect().top : 0;
      return el.getBoundingClientRect().top - containerTop + container.scrollTop;
   }

   public scroll$(): Observable<Event> {
      return fromEvent(this.element, 'scroll', { passive: true });
   }

   public scrollBy(top: number) {
      this.element.scrollBy(0, top);
   }

   public scrollTo(options: ScrollToOptions) {
      this.element.scrollTo(options);
   }

   // #endregion Public Methods (5)

   // #region Private Methods (1)

   private isShell(el: HTMLElement): boolean {
      return el.id === APP_SCROLL_ID;
   }

   // #endregion Private Methods (1)
}

/**
 * Router anchor scrolling and `ViewportScroller.scrollToAnchor` scroll the window by default; this points them at
 * the app shell's scroll container.
 */
@Injectable()
export class AppViewportScroller extends ViewportScroller {
   // #region Properties (2)

   private readonly appScroll = inject(AppScrollService);
   private offset: () => [number, number] = () => [0, 0];

   // #endregion Properties (2)

   // #region Public Methods (5)

   public getScrollPosition(): [number, number] {
      const el = this.appScroll.element;
      return [el.scrollLeft, el.scrollTop];
   }

   public scrollToAnchor(anchor: string, options?: ScrollOptions) {
      const target = document.getElementById(anchor) ?? document.getElementsByName(anchor)[0];
      if (!target) {
         return;
      }
      const [left, top] = this.offset();
      const el = this.appScroll.element;
      const rect = target.getBoundingClientRect();
      const containerRect = el.getBoundingClientRect();
      this.appScroll.scrollTo({
         left: rect.left - containerRect.left + el.scrollLeft - left,
         top: this.appScroll.offsetTop(target) - top,
         behavior: options?.behavior,
      });
   }

   public scrollToPosition([left, top]: [number, number], options?: ScrollOptions) {
      this.appScroll.scrollTo({ left, top, behavior: options?.behavior });
   }

   public setHistoryScrollRestoration(scrollRestoration: 'auto' | 'manual') {
      history.scrollRestoration = scrollRestoration;
   }

   public setOffset(offset: [number, number] | (() => [number, number])) {
      this.offset = Array.isArray(offset) ? () => offset : offset;
   }

   // #endregion Public Methods (5)
}
