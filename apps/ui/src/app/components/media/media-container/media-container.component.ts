import {
   ChangeDetectorRef,
   Component,
   DestroyRef,
   ElementRef,
   Input,
   NgZone,
   OnChanges,
   OnDestroy,
   OnInit,
   ViewChild,
   inject,
   input,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { User } from '@app/types/user.type';
import { ModalWindowService } from '@services/modal-window.service';
import { AppScrollService } from '@services/app-scroll.service';
import {
   extractMediaName,
   filterSelectedMedia,
   toRawMedia,
   toSelectableedMedia,
} from '@helpers/media.helper';
import {
   Virtualizer,
   elementScroll,
   observeElementOffset,
   observeElementRect,
   observeWindowOffset,
   observeWindowRect,
   windowScroll,
} from '@tanstack/virtual-core';
import { Observable, Subscription } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';

import { MediaModalViewComponent } from '../media-modal-view/media-modal-view.component';
import { WatchedForum } from '@app/types/forum.type';
import { Media, SelectableMedia, LassoPoint, LassoRect } from '@app/types/media.type';
import { ImageKind, MediaCursor, MediaDataService } from './../../../services/data/media-data.service';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { UserHeaderComponent } from '../../cadre-sheets/user-header/user-header.component';
import { MediaItemComponent } from '../media-item/media-item.component';
import { UiButtonComponent } from '../../ui/button/ui-button.component';
import { UiChipComponent } from '../../ui/chip/ui-chip.component';
import { UiForumSearchComponent } from '../../ui/search/ui-forum-search.component';
import { UiUserSearchComponent } from '../../ui/search/ui-user-search.component';
import { UiSegmentedComponent, UiSegmentedOption } from '../../ui/segmented/ui-segmented.component';
import { Store } from '@ngxs/store';
import { MediaState } from '@app/store/media/media.state';
import { SetMediaDetailsVisibility } from '@app/store/media/media.actions';
import { LiveDataService } from '@app/services/live-data.service';
import { RangeSelectorComponent } from '../../range-selector/range-selector.component';

const TILE_SIZE_KEY = 'media.tileSize';
const LASSO_START_DISTANCE = 6;
const LASSO_LONG_PRESS_MS = 280;
const AUTOSCROLL_EDGE = 56;
const AUTOSCROLL_MAX_SPEED = 22;
const STACK_PREVIEW_SIZE = 4;

/** A rectangular drag selection. `anchor` is grid-relative, so it stays put while the page scrolls. */
type LassoSession = {
   pointerId: number;
   clientX: number;
   clientY: number;
   startX: number;
   startY: number;
   anchor: LassoPoint;
   base: Set<string>;
   mode: 'add' | 'subtract' | 'invert';
   active: boolean;
   armed: boolean;
   pressTimer?: ReturnType<typeof setTimeout>;
   lastRect: string;
};

@Component({
   selector: 'regor-media-container',
   templateUrl: './media-container.component.html',
   styleUrls: ['./media-container.component.scss'],
   imports: [
      UiUserSearchComponent,
      UiForumSearchComponent,
      UiButtonComponent,
      UiChipComponent,
      UiSegmentedComponent,
      ForumGlyphComponent,
      FaIconComponent,
      UserHeaderComponent,
      MediaItemComponent,
      RangeSelectorComponent,
   ],
})
export class MediaContainerComponent implements OnChanges, OnInit, OnDestroy {
   private mediaDataService = inject(MediaDataService);
   private liveDataService = inject(LiveDataService);
   private modalWindowService = inject(ModalWindowService);
   private store = inject(Store);
   private router = inject(Router);
   private destroyRef = inject(DestroyRef);
   private appScroll = inject(AppScrollService);

   // #region Properties (12)

   private mediaSubscription?: Subscription;
   private observer?: IntersectionObserver;
   private sentinelEl?: HTMLElement;
   private loading = false;
   public freshMediaNames = new Set<string>();

   @ViewChild('sentinel')
   public set sentinel(ref: ElementRef<HTMLElement> | undefined) {
      this.observer?.disconnect();
      this.sentinelEl = ref?.nativeElement;
      this.observeSentinel();
   }

   public deleteStreamMonitor = createMonitorSignal();
   public readonly displayedInDialog = input(undefined);
   public forum: WatchedForum | null = null;
   public hasMore = true;
   public imageKind: ImageKind = 'ALL';
   public readonly imageKindOptions: UiSegmentedOption[] = [
      { id: 'ALL', label: 'Összes' },
      { id: 'STATIC', label: 'Állóképek', icon: ['fas', 'images'] },
      { id: 'ANIMATED', label: 'Mozgóképek (GIF)', icon: ['fas', 'play'] },
   ];
   public readonly limit = input(250);
   public media: SelectableMedia[] = [];
   public selectableImages = false;
   public selectedMedia: SelectableMedia[] = [];
   public stackPreview: SelectableMedia[] = [];
   public selectionTrayOpen = false;
   public streamMonitor = createMonitorSignal();
   @Input()
   public userId!: string;

   public mediaDetailsVisibility = this.store.selectSignal(MediaState.getMediaDetailsVisibility);

   public readonly minTileSize = 56;
   public readonly maxTileSize = 360;
   public tileSize = this.loadTileSize();
   public cols = 1;
   public gap = 8;
   public padTop = 0;
   public padBottom = 0;
   public visibleMedia: SelectableMedia[] = [];

   private cdr = inject(ChangeDetectorRef);
   private zone = inject(NgZone);
   private host = inject<ElementRef<HTMLElement>>(ElementRef);
   private gridEl?: HTMLElement;
   private scrollerEl?: HTMLElement | null;
   private resizeObserver?: ResizeObserver;
   private lastWidth = 0;
   private rafId = 0;
   private destroyed = false;
   private cleanups: (() => void)[] = [];
   private visibleKey = '';
   private gridCleanups: (() => void)[] = [];
   private lasso?: LassoSession;
   private lassoRaf = 0;
   private suppressClick = false;

   @ViewChild('lassoShape')
   public lassoShape?: ElementRef<SVGRectElement>;

   @ViewChild('grid')
   public set grid(ref: ElementRef<HTMLElement> | undefined) {
      if (ref?.nativeElement === this.gridEl) {
         return;
      }
      this.detachGrid();
      this.gridEl = ref?.nativeElement;
      if (this.gridEl) {
         this.attachGrid(this.gridEl);
      }
   }

   public detailLevel: 'none' | 'compact' | 'full' = 'full';

   private levelFor(cell: number): 'none' | 'compact' | 'full' {
      return cell < 84 ? 'none' : cell < 112 ? 'compact' : 'full';
   }

   // #endregion Properties (12)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public toggleMediaDetailsVisibility() {
      this.store.dispatch(new SetMediaDetailsVisibility(!this.mediaDetailsVisibility()));
   }

   public get mediaWithoutSelection(): Media[] {
      return this.media.map(toRawMedia);
   }

   // #endregion Public Accessors (1)

   // #region Private Accessors (1)

   private get forumId() {
      return this.forum?.disqusID ?? 'ALL';
   }

   // #endregion Private Accessors (1)

   // #region Public Methods (11)

   public deleteImages() {
      this.mediaDataService
         .bulkDeleteMedia(this.selectedMedia.map(extractMediaName))
         .pipe(monitorSignal(this.deleteStreamMonitor))
         .subscribe({
            next: () => {
               this.selectableImages = false;
               this.selectionTrayOpen = false;
               this.displayView();
               this.cdr.markForCheck();
            },
            error: () => {},
         });
   }

   public displayMedia(media: Media, entries: Media[]) {
      const imageDialog = this.modalWindowService.showModalWindow<MediaModalViewComponent>(
         MediaModalViewComponent,
         {},
         'xl',
         'Média',
         true,
         true,
      );
      imageDialog.setMedia(media, entries);
   }

   public displayView() {
      this.mediaSubscription?.unsubscribe();
      this.loading = false;
      this.clearMediaItems();
      this.hasMore = true;
      this.loadMore();
   }

   public forumSelected(forum: WatchedForum) {
      this.forum = forum;
      this.displayView();
   }

   public ngOnChanges() {
      this.displayView();
   }

   public ngOnInit() {
      this.observer = new IntersectionObserver(
         (entries) => {
            if (entries.some((e) => e.isIntersecting)) {
               this.loadMore();
            }
         },
         { root: this.appScroll.observerRoot, rootMargin: '400px' },
      );
      this.observeSentinel();
      this.liveDataService.mediaEvents
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe((media) => this.onLiveMedia(media));
      this.liveDataService.startLiveMedia().catch(() => {});
      this.zone.runOutsideAngular(() => this.registerZoomGestures());
   }

   public ngOnDestroy() {
      this.destroyed = true;
      cancelAnimationFrame(this.rafId);
      this.detachGrid();
      this.cleanups.forEach((fn) => fn());
      this.observer?.disconnect();
      this.liveDataService.stopLiveMedia();
   }

   public setTileSize(size: number) {
      const next = Math.round(Math.min(this.maxTileSize, Math.max(this.minTileSize, size)));
      if (next === this.tileSize) {
         return;
      }
      const anchor = this.captureAnchor();
      this.tileSize = next;
      try {
         localStorage.setItem(TILE_SIZE_KEY, String(next));
      } catch {}
      this.updateWindow();
      this.cdr.detectChanges();
      if (anchor) {
         this.restoreAnchor(anchor);
         this.updateWindow();
         this.cdr.detectChanges();
      }
   }

   public loadMore() {
      if (!this.hasMore || this.loading) {
         return;
      }
      this.loading = true;
      let received = 0;
      const cursor = this.nextCursor();
      this.mediaSubscription = this.source(cursor)
         .pipe(monitorSignal(this.streamMonitor), takeUntilDestroyed(this.destroyRef))
         .subscribe({
            next: (item) => {
               ++received;
               // A live insert may also arrive via the page; skip duplicates.
               if (!this.hasMedia(item.name)) {
                  this.media.push(toSelectableedMedia(item));
                  this.scheduleUpdate();
                  this.cdr.markForCheck();
               }
            },
            error: () => {
               this.loading = false;
               this.cdr.markForCheck();
            },
            complete: () => {
               this.loading = false;
               this.hasMore = received >= this.limit();
               // Re-observe so a still-visible sentinel triggers the next page.
               this.observeSentinel();
               this.cdr.markForCheck();
            },
         });
   }

   public removeForum() {
      this.forum = null;
      this.displayView();
   }

   public setImageKind(imageKind: string) {
      this.imageKind = imageKind as ImageKind;
      this.displayView();
   }

   public toggleImageSlection() {
      this.selectableImages = !this.selectableImages;
      if (!this.selectableImages) {
         this.selectionTrayOpen = false;
         this.cancelLasso();
         this.clearSelection();
      }
   }

   public toggleSelectionTray() {
      this.selectionTrayOpen = !this.selectionTrayOpen;
   }

   public setSelected(item: SelectableMedia, selected: boolean) {
      if (item.selected === selected) {
         return;
      }
      item.selected = selected;
      this.refreshSelection();
   }

   public clearSelection() {
      let changed = false;
      for (const item of this.media) {
         if (item.selected) {
            item.selected = false;
            changed = true;
         }
      }
      if (changed || this.selectedMedia.length > 0) {
         this.refreshSelection();
      }
   }

   public selectedOverflow() {
      return Math.max(0, this.selectedMedia.length - this.stackPreview.length);
   }

   public thumbUrl(media: Media) {
      return `url(${this.mediaDataService.getSavedMediaSrc(media, true)})`;
   }

   public viewSelected(item: SelectableMedia) {
      this.displayMedia(
         item.media,
         this.selectedMedia.map(toRawMedia),
      );
   }

   public userSelected(user: User) {
      this.router.navigate(['media-view', user.userId]);
   }

   // #endregion Public Methods (11)

   // #region Private Methods (3)

   private clearMediaItems() {
      this.cancelLasso();
      this.media = [];
      this.visibleMedia = [];
      this.visibleKey = '';
      this.padTop = 0;
      this.padBottom = 0;
      this.freshMediaNames.clear();
      this.refreshSelection();
   }

   private refreshSelection() {
      this.selectedMedia = this.media.filter(filterSelectedMedia);
      this.stackPreview = this.selectedMedia.slice(-STACK_PREVIEW_SIZE);
      if (this.selectedMedia.length === 0) {
         this.selectionTrayOpen = false;
      }
      this.cdr.markForCheck();
   }

   private onLiveMedia(media: Media) {
      if (this.userId && media.lastUserId !== this.userId) {
         return;
      }
      if (this.forumId !== 'ALL' && media.lastForum !== this.forumId) {
         return;
      }
      if (
         (this.imageKind === 'ANIMATED' && !media.isAnimated) ||
         (this.imageKind === 'STATIC' && media.isAnimated)
      ) {
         return;
      }
      const existing = this.media.find((m) => m.media.name === media.name);
      this.freshMediaNames.add(media.name);
      this.media = [
         toSelectableedMedia(media, existing?.selected),
         ...this.media.filter((m) => m.media.name !== media.name),
      ];
      // Force a window recompute: a moved item at index 0 leaves the cache key unchanged otherwise.
      this.visibleKey = '';
      this.refreshSelection();
      this.scheduleUpdate();
      this.cdr.markForCheck();
   }

   private loadTileSize() {
      try {
         const stored = Number(localStorage.getItem(TILE_SIZE_KEY));
         if (stored >= this.minTileSize && stored <= this.maxTileSize) {
            return stored;
         }
      } catch {}
      return 136;
   }

   private layout(width: number, size: number) {
      const gap = size < 100 ? 3 : size < 200 ? 8 : 12;
      const cols = Math.max(1, Math.floor((width + gap) / (size + gap)));
      const cell = (width - gap * (cols - 1)) / cols;
      return { gap, cols, rowH: cell + gap };
   }

   /** The closest scrolling ancestor (e.g. a dialog body), else the app shell's page scroller. */
   private findScroller(el: HTMLElement): HTMLElement | null {
      const page = this.appScroll.element;
      for (let p = el.parentElement; p && p !== page; p = p.parentElement) {
         const overflowY = getComputedStyle(p).overflowY;
         if ((overflowY === 'auto' || overflowY === 'scroll') && p.scrollHeight > p.clientHeight) {
            return p;
         }
      }
      return page.contains(el) ? this.appScroll.observerRoot : null;
   }

   private viewport() {
      const s = this.scrollerEl;
      if (s) {
         const r = s.getBoundingClientRect();
         return { top: r.top, height: s.clientHeight };
      }
      return { top: 0, height: window.innerHeight };
   }

   private attachGrid(grid: HTMLElement) {
      this.scrollerEl = this.findScroller(grid);
      const scroller = this.scrollerEl;
      const base = {
         count: 0,
         overscan: 2,
         estimateSize: () => 100,
         onChange: () => this.scheduleUpdate(),
      };
      // TanStack Virtual drives the row window; one virtual item == one grid row.
      this.virtualizer = (
         scroller
            ? new Virtualizer<HTMLElement, Element>({
                 ...base,
                 getScrollElement: () => scroller,
                 observeElementRect,
                 observeElementOffset,
                 scrollToFn: elementScroll,
              })
            : new Virtualizer<Window, Element>({
                 ...base,
                 getScrollElement: () => window,
                 observeElementRect: observeWindowRect,
                 observeElementOffset: observeWindowOffset,
                 scrollToFn: windowScroll,
              })
      ) as Virtualizer<HTMLElement | Window, Element>;
      this.zone.runOutsideAngular(() => {
         this.gridCleanup = this.virtualizer?._didMount();
         this.virtualizer?._willUpdate();
         this.resizeObserver = new ResizeObserver(() => {
            if (grid.clientWidth !== this.lastWidth) {
               this.scheduleUpdate();
            }
         });
         this.resizeObserver.observe(grid);
         this.registerLassoGestures(grid);
      });
      this.scheduleUpdate();
   }

   private gridCleanup?: () => void;
   private virtualizer?: Virtualizer<HTMLElement | Window, Element>;
   private lastRowH = 0;

   private detachGrid() {
      this.cancelLasso();
      this.gridCleanups.forEach((fn) => fn());
      this.gridCleanups = [];
      this.gridCleanup?.();
      this.gridCleanup = undefined;
      this.virtualizer = undefined;
      this.lastRowH = 0;
      this.resizeObserver?.disconnect();
      this.resizeObserver = undefined;
      this.scrollerEl = undefined;
   }

   private scheduleUpdate() {
      if (this.rafId || this.destroyed) {
         return;
      }
      this.rafId = requestAnimationFrame(() => {
         this.rafId = 0;
         if (this.destroyed) {
            return;
         }
         if (this.updateWindow()) {
            this.cdr.detectChanges();
         }
      });
   }

   /** Computes the rendered slice of rows; returns true if the view model changed. */
   private updateWindow(): boolean {
      const grid = this.gridEl;
      if (!grid) {
         return false;
      }
      const width = grid.clientWidth;
      this.lastWidth = width;
      const { gap, cols, rowH } = this.layout(width, this.tileSize);
      const rows = Math.ceil(this.media.length / cols);
      const virtualizer = this.virtualizer;
      if (!virtualizer) {
         return false;
      }
      const gridTop = grid.getBoundingClientRect().top;
      const scrollMargin = this.scrollerEl
         ? gridTop - this.scrollerEl.getBoundingClientRect().top + this.scrollerEl.scrollTop
         : gridTop + window.scrollY;
      virtualizer.setOptions({
         ...virtualizer.options,
         count: rows,
         estimateSize: () => rowH,
         scrollMargin,
      });
      if (Math.abs(rowH - this.lastRowH) > 0.01) {
         this.lastRowH = rowH;
         virtualizer.measure();
      }
      virtualizer._willUpdate();
      const items = virtualizer.getVirtualItems();
      const first = items[0];
      const last = items[items.length - 1];
      const start = first?.index ?? 0;
      const end = last ? last.index + 1 : 0;

      const level = this.levelFor(rowH - gap);

      const key = `${cols}|${gap}|${Math.round(rowH)}|${level}|${start}|${end}|${this.media.length}|${this.media[0]?.media.name}`;
      if (key === this.visibleKey) {
         return false;
      }
      this.visibleKey = key;
      this.detailLevel = level;
      this.cols = cols;
      this.gap = gap;
      this.padTop = first ? first.start - scrollMargin : 0;
      this.padBottom = last ? virtualizer.getTotalSize() - last.end : 0;
      this.visibleMedia = this.media.slice(start * cols, end * cols);
      return true;
   }

   private captureAnchor() {
      const grid = this.gridEl;
      if (!grid) {
         return null;
      }
      const { cols, rowH } = this.layout(grid.clientWidth, this.tileSize);
      const offset = this.viewport().top - grid.getBoundingClientRect().top;
      if (offset <= 0) {
         return null;
      }
      return { index: Math.floor(offset / rowH) * cols, offset };
   }

   private restoreAnchor(anchor: { index: number; offset: number }) {
      const grid = this.gridEl;
      if (!grid) {
         return;
      }
      const { cols, rowH } = this.layout(grid.clientWidth, this.tileSize);
      const delta = Math.floor(anchor.index / cols) * rowH - anchor.offset;
      if (this.scrollerEl) {
         this.scrollerEl.scrollTop += delta;
      } else {
         window.scrollBy(0, delta);
      }
   }

   private registerZoomGestures() {
      const host = this.host.nativeElement;
      const onWheel = (e: WheelEvent) => {
         if (!e.ctrlKey) {
            return;
         }
         e.preventDefault();
         this.setTileSize(this.tileSize * Math.exp(-e.deltaY * 0.004));
      };
      let pinch: { dist: number; size: number } | null = null;
      const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
      const onTouchStart = (e: TouchEvent) => {
         pinch = e.touches.length === 2 ? { dist: dist(e.touches), size: this.tileSize } : null;
      };
      const onTouchMove = (e: TouchEvent) => {
         if (pinch && e.touches.length === 2) {
            e.preventDefault();
            this.setTileSize(pinch.size * (dist(e.touches) / pinch.dist));
         }
      };
      const onTouchEnd = () => (pinch = null);
      host.addEventListener('wheel', onWheel, { passive: false });
      host.addEventListener('touchstart', onTouchStart, { passive: true });
      host.addEventListener('touchmove', onTouchMove, { passive: false });
      host.addEventListener('touchend', onTouchEnd, { passive: true });
      this.cleanups.push(() => {
         host.removeEventListener('wheel', onWheel);
         host.removeEventListener('touchstart', onTouchStart);
         host.removeEventListener('touchmove', onTouchMove);
         host.removeEventListener('touchend', onTouchEnd);
      });
   }

   private registerLassoGestures(grid: HTMLElement) {
      const onDown = (e: PointerEvent) => this.onLassoDown(e, grid);
      const onMove = (e: PointerEvent) => this.onLassoMove(e, grid);
      const onEnd = (e: PointerEvent) => this.onLassoEnd(e, grid);
      const onClick = (e: MouseEvent) => {
         if (this.suppressClick) {
            e.stopPropagation();
            e.preventDefault();
         }
      };
      // After a long press the finger drives the marquee, so the page must not scroll under it.
      const onTouchMove = (e: TouchEvent) => {
         if (this.lasso?.armed && e.cancelable) {
            e.preventDefault();
         }
      };
      grid.addEventListener('pointerdown', onDown);
      grid.addEventListener('pointermove', onMove);
      grid.addEventListener('pointerup', onEnd);
      grid.addEventListener('pointercancel', onEnd);
      grid.addEventListener('click', onClick, true);
      grid.addEventListener('touchmove', onTouchMove, { passive: false });
      this.gridCleanups.push(() => {
         grid.removeEventListener('pointerdown', onDown);
         grid.removeEventListener('pointermove', onMove);
         grid.removeEventListener('pointerup', onEnd);
         grid.removeEventListener('pointercancel', onEnd);
         grid.removeEventListener('click', onClick, true);
         grid.removeEventListener('touchmove', onTouchMove);
      });
   }

   private onLassoDown(e: PointerEvent, grid: HTMLElement) {
      if (!this.selectableImages || !e.isPrimary || e.button !== 0) {
         return;
      }
      const isTouch = e.pointerType === 'touch';
      const gridRect = grid.getBoundingClientRect();
      const lasso: LassoSession = {
         pointerId: e.pointerId,
         clientX: e.clientX,
         clientY: e.clientY,
         startX: e.clientX,
         startY: e.clientY,
         anchor: { x: e.clientX - gridRect.left, y: e.clientY - gridRect.top },
         base: new Set(this.selectedMedia.map(extractMediaName)),
         mode: e.shiftKey ? 'invert' : e.altKey || e.ctrlKey || e.metaKey ? 'subtract' : 'add',
         active: false,
         // Mouse and pen draw right away; touch needs a long press so a swipe still scrolls.
         armed: !isTouch,
         lastRect: '',
      };
      if (isTouch) {
         lasso.pressTimer = setTimeout(() => {
            lasso.armed = true;
            navigator.vibrate?.(12);
         }, LASSO_LONG_PRESS_MS);
      }
      this.lasso = lasso;
   }

   private onLassoMove(e: PointerEvent, grid: HTMLElement) {
      const lasso = this.lasso;
      if (!lasso || e.pointerId !== lasso.pointerId) {
         return;
      }
      lasso.clientX = e.clientX;
      lasso.clientY = e.clientY;
      if (lasso.active) {
         return;
      }
      const moved = Math.hypot(e.clientX - lasso.startX, e.clientY - lasso.startY);
      if (!lasso.armed) {
         // Finger moved before the long press finished: this is a scroll, not a selection.
         if (moved > LASSO_START_DISTANCE * 2) {
            this.cancelLasso();
         }
         return;
      }
      if (moved < LASSO_START_DISTANCE) {
         return;
      }
      lasso.active = true;
      try {
         grid.setPointerCapture(e.pointerId);
      } catch {}
      this.startLassoLoop(grid);
   }

   private onLassoEnd(e: PointerEvent, grid: HTMLElement) {
      const lasso = this.lasso;
      if (!lasso || e.pointerId !== lasso.pointerId) {
         return;
      }
      if (lasso.active) {
         this.applyLasso(lasso, grid);
         // The click that follows a drag must not toggle the tile under the pointer.
         this.suppressClick = true;
         setTimeout(() => (this.suppressClick = false));
      }
      this.cancelLasso();
   }

   private cancelLasso() {
      cancelAnimationFrame(this.lassoRaf);
      this.lassoRaf = 0;
      const lasso = this.lasso;
      this.lasso = undefined;
      clearTimeout(lasso?.pressTimer);
      this.lassoShape?.nativeElement.setAttribute('width', '0');
      this.lassoShape?.nativeElement.setAttribute('height', '0');
      if (lasso?.active) {
         try {
            this.gridEl?.releasePointerCapture(lasso.pointerId);
         } catch {}
      }
   }

   private lassoRect(lasso: LassoSession, grid: HTMLElement): LassoRect {
      const gridRect = grid.getBoundingClientRect();
      const x = lasso.clientX - gridRect.left;
      const y = lasso.clientY - gridRect.top;
      return {
         x: Math.min(lasso.anchor.x, x),
         y: Math.min(lasso.anchor.y, y),
         width: Math.abs(x - lasso.anchor.x),
         height: Math.abs(y - lasso.anchor.y),
      };
   }

   private startLassoLoop(grid: HTMLElement) {
      const tick = () => {
         const lasso = this.lasso;
         if (!lasso?.active) {
            this.lassoRaf = 0;
            return;
         }
         const delta = this.autoScrollDelta(lasso.clientY);
         if (delta !== 0) {
            if (this.scrollerEl) {
               this.scrollerEl.scrollTop += delta;
            } else {
               window.scrollBy(0, delta);
            }
         }
         const rect = this.lassoRect(lasso, grid);
         const key = `${rect.x}|${rect.y}|${rect.width}|${rect.height}`;
         if (key !== lasso.lastRect) {
            lasso.lastRect = key;
            const shape = this.lassoShape?.nativeElement;
            shape?.setAttribute('x', String(rect.x));
            shape?.setAttribute('y', String(rect.y));
            shape?.setAttribute('width', String(rect.width));
            shape?.setAttribute('height', String(rect.height));
            this.applyLasso(lasso, grid);
         }
         this.lassoRaf = requestAnimationFrame(tick);
      };
      this.lassoRaf = requestAnimationFrame(tick);
   }

   private autoScrollDelta(clientY: number) {
      const { top, height } = this.viewport();
      const fromTop = top + AUTOSCROLL_EDGE - clientY;
      const fromBottom = clientY - (top + height - AUTOSCROLL_EDGE);
      if (fromTop > 0) {
         return -Math.max(1, Math.round(AUTOSCROLL_MAX_SPEED * Math.min(1, fromTop / AUTOSCROLL_EDGE)));
      }
      if (fromBottom > 0) {
         return Math.max(1, Math.round(AUTOSCROLL_MAX_SPEED * Math.min(1, fromBottom / AUTOSCROLL_EDGE)));
      }
      return 0;
   }

   /** Hit-tests every tile by geometry, so rows outside the virtualized window are selected too. */
   private applyLasso(lasso: LassoSession, grid: HTMLElement) {
      const bounds = this.lassoRect(lasso, grid);
      const { cols, rowH, gap } = this.layout(grid.clientWidth, this.tileSize);
      const cell = rowH - gap;
      let changed = false;
      this.media.forEach((item, index) => {
         const x = (index % cols) * rowH;
         const y = Math.floor(index / cols) * rowH;
         const hit =
            x <= bounds.x + bounds.width &&
            bounds.x <= x + cell &&
            y <= bounds.y + bounds.height &&
            bounds.y <= y + cell;
         const wasSelected = lasso.base.has(item.media.name);
         const selected = !hit
            ? wasSelected
            : lasso.mode === 'invert'
              ? !wasSelected
              : lasso.mode === 'add';
         if (item.selected !== selected) {
            item.selected = selected;
            changed = true;
         }
      });
      if (changed) {
         this.refreshSelection();
         this.cdr.detectChanges();
      }
   }

   private hasMedia(name: string) {
      return this.media.some((m) => m.media.name === name);
   }

   private observeSentinel() {
      if (this.observer && this.sentinelEl) {
         this.observer.unobserve(this.sentinelEl);
         this.observer.observe(this.sentinelEl);
      }
   }

   private nextCursor(): MediaCursor | undefined {
      const last = this.media[this.media.length - 1]?.media;
      if (!last) {
         return undefined;
      }
      const before = last.lastTime instanceof Date ? last.lastTime.toISOString() : last.lastTime;
      return { before, beforeName: last.name };
   }

   private source(cursor?: MediaCursor): Observable<Media> {
      return this.userId
         ? this.mediaDataService.getSavedMediaByUserIdStream(
              this.userId,
              this.imageKind,
              this.forumId,
              this.limit(),
              cursor,
           )
         : this.mediaDataService.getSavedMediaLastDayStream(
              this.imageKind,
              this.forumId,
              this.limit(),
              cursor,
           );
   }

   // #endregion Private Methods (3)
}
