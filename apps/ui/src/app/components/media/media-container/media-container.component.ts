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
import { Media, SelectableMedia } from '@app/types/media.type';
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

   public get selectedMedia() {
      return this.media.filter(filterSelectedMedia);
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
         'lg',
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
         { rootMargin: '400px' },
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
   }

   public userSelected(user: User) {
      this.router.navigate(['media-view', user.userId]);
   }

   // #endregion Public Methods (11)

   // #region Private Methods (3)

   private clearMediaItems() {
      this.media = [];
      this.visibleMedia = [];
      this.visibleKey = '';
      this.padTop = 0;
      this.padBottom = 0;
      this.freshMediaNames.clear();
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

   private findScroller(el: HTMLElement): HTMLElement | null {
      for (let p = el.parentElement; p; p = p.parentElement) {
         const overflowY = getComputedStyle(p).overflowY;
         if ((overflowY === 'auto' || overflowY === 'scroll') && p.scrollHeight > p.clientHeight) {
            return p;
         }
      }
      return null;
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
      });
      this.scheduleUpdate();
   }

   private gridCleanup?: () => void;
   private virtualizer?: Virtualizer<HTMLElement | Window, Element>;
   private lastRowH = 0;

   private detachGrid() {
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
