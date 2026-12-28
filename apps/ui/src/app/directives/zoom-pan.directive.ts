import { computed, DestroyRef, Directive, ElementRef, inject, input, signal } from '@angular/core';
import { ImageSize } from '@app/types/media.type';

type Point = { x: number; y: number };

/** The zoom factor and where the top-left corner of the picture is inside the host. */
type View = Point & { scale: number };

type Layout = {
   image: HTMLElement;
   /** The untransformed element box, relative to the visible part of the host. */
   left: number;
   top: number;
   /** Where the picture sits inside the element box (`object-fit: contain`). */
   insetX: number;
   insetY: number;
   width: number;
   height: number;
   viewWidth: number;
   viewHeight: number;
};

const minMaxScale = 4;
const tapScale = 2.5;
const moveThreshold = 5;
const doubleTapMs = 400;
const doubleTapDistance = 30;
const animationMs = 200;

/**
 * Zooms and pans the host's first child (an image) inside the host, leaving the page's viewport alone.
 * Mouse: wheel, double-click and drag. Touch: pinch, double-tap and drag. A picture taller than the host keeps
 * scrolling with the plain wheel; Ctrl + wheel (or a trackpad pinch) zooms it.
 */
@Directive({
   selector: '[regorZoomPan]',
   host: {
      '[class.zoom-pan-zoomed]': 'zoomed()',
      '[class.zoom-pan-dragging]': 'dragging()',
      '(pointerdown)': 'onPointerDown($event)',
      '(pointermove)': 'onPointerMove($event)',
      '(pointerup)': 'onPointerEnd($event)',
      '(pointercancel)': 'onPointerEnd($event)',
      '(wheel)': 'onWheel($event)',
      '(touchmove)': 'onTouchMove($event)',
      '(gesturestart)': 'onGestureStart($event)',
      '(gesturechange)': 'onGestureChange($event)',
   },
})
export class ZoomPanDirective {
   /** Natural size of the picture; zooming is off until it is known. */
   public readonly size = input<ImageSize | null>(null, { alias: 'regorZoomPan' });

   private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
   private readonly view = signal<View | null>(null);
   public readonly zoomed = computed(() => this.view() !== null);
   public readonly percent = computed(() => Math.round((this.view()?.scale ?? 1) * 100));
   public readonly dragging = signal(false);
   /** The last press became a drag or a pinch, so a click that follows it is not meant as a click. */
   public dragged = false;

   private readonly pointers = new Map<number, Point>();
   private gesture: { view: View; center: Point; distance: number } | null = null;
   private pressedAt = 0;
   private lastTap: (Point & { time: number }) | null = null;
   private safariScale = 1;

   constructor() {
      const resize = new ResizeObserver(() => {
         const view = this.view();
         if (view) {
            this.show(view);
         }
      });
      resize.observe(this.element);
      inject(DestroyRef).onDestroy(() => resize.disconnect());
   }

   public zoomBy(factor: number): void {
      const center = { x: this.element.clientWidth / 2, y: this.element.clientHeight / 2 };
      this.zoomAt((this.view()?.scale ?? 1) * factor, center, true);
   }

   public reset(): void {
      this.zoomBy(0);
   }

   protected onPointerDown(event: PointerEvent): void {
      if (event.button !== 0) {
         return;
      }
      if (event.pointerType === 'mouse') {
         // No native image drag or text selection.
         event.preventDefault();
         this.pointers.clear();
      }
      if (!this.pointers.size) {
         this.dragged = false;
         this.pressedAt = event.timeStamp;
      }
      this.pointers.set(event.pointerId, this.point(event));
      this.dragged ||= this.pointers.size > 1;
      this.startGesture();
   }

   protected onPointerMove(event: PointerEvent): void {
      if (!this.pointers.has(event.pointerId)) {
         return;
      }
      // The button was released outside the host before the pointer got captured.
      if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
         this.onPointerEnd(event);
         return;
      }
      this.pointers.set(event.pointerId, this.point(event));
      const gesture = this.gesture;
      if (!gesture) {
         return;
      }
      const { center, distance } = this.span();
      const pinching = this.pointers.size > 1;
      const moved = Math.hypot(center.x - gesture.center.x, center.y - gesture.center.y);
      if (!pinching && !this.dragged && moved < moveThreshold) {
         return;
      }
      this.dragged = true;
      if (!pinching && !this.zoomed()) {
         return;
      }
      this.element.setPointerCapture(event.pointerId);
      this.dragging.set(true);
      const layout = this.layout();
      if (!layout) {
         return;
      }
      const scale =
         pinching && gesture.distance
            ? this.limitScale((gesture.view.scale * distance) / gesture.distance, layout)
            : gesture.view.scale;
      const ratio = scale / gesture.view.scale;
      this.show({
         scale,
         x: center.x - (gesture.center.x - gesture.view.x) * ratio,
         y: center.y - (gesture.center.y - gesture.view.y) * ratio,
      });
   }

   protected onPointerEnd(event: PointerEvent): void {
      if (!this.pointers.delete(event.pointerId)) {
         return;
      }
      if (this.pointers.size) {
         this.startGesture();
         return;
      }
      this.gesture = null;
      this.dragging.set(false);
      if (event.type !== 'pointerup' || this.dragged || event.timeStamp - this.pressedAt > doubleTapMs) {
         this.lastTap = null;
         return;
      }
      this.onTap(this.point(event), event.timeStamp);
   }

   protected onWheel(event: WheelEvent): void {
      const layout = this.layout();
      // Ctrl + wheel (also a trackpad pinch) would otherwise zoom the whole page.
      if (event.ctrlKey) {
         event.preventDefault();
      }
      if (!layout) {
         return;
      }
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
      const dx = event.deltaX * unit;
      const dy = event.deltaY * unit;
      const view = this.view();
      const tall = layout.height > layout.viewHeight + 1;
      if (!event.ctrlKey && (tall || Math.abs(dx) > Math.abs(dy))) {
         if (view) {
            event.preventDefault();
            this.show({ scale: view.scale, x: view.x - dx, y: view.y - dy });
         }
         return;
      }
      // Nothing to zoom out of: leave the wheel to whatever scrolls around the picture.
      if (!event.ctrlKey && !view && dy > 0) {
         return;
      }
      event.preventDefault();
      // A mouse wheel notch is about 100, a trackpad pinch sends small deltas; both zoom by about 28% at most.
      const [limit, speed] = event.ctrlKey ? [25, 0.01] : [100, 0.0025];
      const delta = Math.max(-limit, Math.min(limit, dy));
      this.zoomAt((view?.scale ?? 1) * Math.exp(-delta * speed), this.point(event));
   }

   /** Keeps two fingers from scrolling or zooming the page. */
   protected onTouchMove(event: TouchEvent): void {
      if ((event.touches.length > 1 || this.zoomed()) && event.cancelable) {
         event.preventDefault();
      }
   }

   // Safari reports a trackpad pinch with gesture events; on iOS the pointers already handle it.
   protected onGestureStart(event: Event): void {
      event.preventDefault();
      this.safariScale = this.view()?.scale ?? 1;
   }

   protected onGestureChange(event: Event): void {
      event.preventDefault();
      const gesture = event as Event & { scale: number; clientX: number; clientY: number };
      if (!this.pointers.size) {
         this.zoomAt(this.safariScale * gesture.scale, this.point(gesture));
      }
   }

   private onTap(point: Point, time: number): void {
      const last = this.lastTap;
      const double =
         last &&
         time - last.time < doubleTapMs &&
         Math.hypot(point.x - last.x, point.y - last.y) < doubleTapDistance;
      this.lastTap = double ? null : { ...point, time };
      if (double) {
         this.zoomAt(this.zoomed() ? 1 : tapScale, point, true);
      }
   }

   private startGesture(): void {
      const layout = this.layout();
      this.gesture = layout ? { view: this.view() ?? this.restingView(layout), ...this.span() } : null;
   }

   /** Midpoint and spread of the first two pointers. */
   private span(): { center: Point; distance: number } {
      const [a, b = a] = [...this.pointers.values()];
      return {
         center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
         distance: Math.hypot(a.x - b.x, a.y - b.y),
      };
   }

   private point(event: { clientX: number; clientY: number }): Point {
      const rect = this.element.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
   }

   private zoomAt(scale: number, anchor: Point, animate = false): void {
      const layout = this.layout();
      if (!layout) {
         return;
      }
      const view = this.view() ?? this.restingView(layout);
      const next = this.limitScale(scale, layout);
      const ratio = next / view.scale;
      this.show(
         {
            scale: next,
            x: anchor.x - (anchor.x - view.x) * ratio,
            y: anchor.y - (anchor.y - view.y) * ratio,
         },
         animate,
      );
   }

   private show(next: View, animate = false): void {
      const layout = this.layout();
      if (!layout) {
         return;
      }
      const { image } = layout;
      const from = this.view() ?? this.restingView(layout);
      const scale = this.limitScale(next.scale, layout);
      const view = {
         scale,
         x: this.limitAxis(next.x, layout.width * scale, layout.viewWidth),
         y: this.limitAxis(next.y, layout.height * scale, layout.viewHeight),
      };
      image.getAnimations().forEach((animation) => animation.cancel());
      image.style.transformOrigin = '0 0';
      if (scale < 1.01) {
         // Back to the normal layout; a tall picture stays where it was by scrolling there.
         this.element.scrollTop = image.offsetTop + layout.insetY - view.y;
         image.style.transform = '';
         this.view.set(null);
      } else {
         image.style.transform = this.transform(view, layout);
         this.view.set(view);
      }
      if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
         image.animate(
            [
               { transform: this.transform(from, this.layout()!) },
               { transform: image.style.transform || 'none' },
            ],
            { duration: animationMs, easing: 'ease-out' },
         );
      }
   }

   private transform(view: View, layout: Layout): string {
      const x = view.x - layout.left - view.scale * layout.insetX;
      const y = view.y - layout.top - view.scale * layout.insetY;
      return `translate(${x}px, ${y}px) scale(${view.scale})`;
   }

   private restingView(layout: Layout): View {
      return { scale: 1, x: layout.left + layout.insetX, y: layout.top + layout.insetY };
   }

   private limitScale(scale: number, layout: Layout): number {
      const max = Math.max(minMaxScale, (this.size()!.width / layout.width) * 2);
      return Math.max(1, Math.min(max, scale));
   }

   /** Centres the picture while it is smaller than the view, otherwise keeps the view filled. */
   private limitAxis(position: number, length: number, view: number): number {
      return length <= view ? (view - length) / 2 : Math.max(view - length, Math.min(0, position));
   }

   private layout(): Layout | null {
      const image = this.element.firstElementChild as HTMLElement | null;
      const size = this.size();
      if (!image?.offsetWidth || !image.offsetHeight || !size?.width || !size.height) {
         return null;
      }
      const fit = Math.min(image.offsetWidth / size.width, image.offsetHeight / size.height);
      const width = size.width * fit;
      const height = size.height * fit;
      return {
         image,
         left: image.offsetLeft - this.element.scrollLeft,
         top: image.offsetTop - this.element.scrollTop,
         insetX: (image.offsetWidth - width) / 2,
         insetY: (image.offsetHeight - height) / 2,
         width,
         height,
         viewWidth: this.element.clientWidth,
         viewHeight: this.element.clientHeight,
      };
   }
}
