import {
   Component,
   DestroyRef,
   ElementRef,
   Injector,
   OnInit,
   afterNextRender,
   afterRenderEffect,
   computed,
   effect,
   inject,
   signal,
   untracked,
   viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Store } from '@ngxs/store';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { VirtualRowDirective } from '@app/directives/virtual-row.directive';
import { ChronologyRow, Comment, CommentChronology } from '@app/types/comment.type';
import { ThreadLiveItem } from '@app/types/live.type';
import { Thread } from '@app/types/thread.type';
import { Vote } from '@app/types/vote.type';
import {
   applyVote,
   commentSearchText,
   detectOrder,
   detectReplyOrder,
   fitsLoadedRoots,
   flattenChronology,
   insertChronologyReply,
   insertChronologyRoot,
   normalizeSearchText,
   patchChronologyComments,
   verticalSearchText,
} from '@helpers/chronology.helper';
import { dereferLink } from '@helpers/string.helper';
import { ThreadDataService } from '@services/data/thread-data.service';
import { LiveDataService } from '@services/live-data.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { fromEvent, merge, Subscription } from 'rxjs';
import { bufferTime, filter, finalize, map } from 'rxjs/operators';
import { observeWindowOffset, observeWindowRect, VirtualItem, Virtualizer, windowScroll } from '@tanstack/virtual-core';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { LoadingDecoratorComponent } from '../../loading-decorator/loading-decorator.component';
import { ThreadCommentComponent } from '../thread-comment/thread-comment.component';
import { UiButtonComponent } from '../../ui/button/ui-button.component';
import { FormatToNowPipe } from '../../../pipes/format-to-now.pipe';
import { GenericState } from '../../../store/generic/generic.state';

const ROW_ESTIMATE_PX = 130;
const OVERSCAN_ROWS = 6;
const MIN_PAGE_SIZE = 20;
/** Upper bound of the API's `limit` parameter. */
const MAX_PAGE_SIZE = 200;
/** Root comments requested per page, as a multiple of the rows that fit the viewport. */
const PAGE_VIEWPORTS = 4;
/** The next page is fetched once the viewport is this close to the last loaded row. */
const EDGE_ROWS = 2;
/** Keep in sync with the `--chron-step` breakpoint in the stylesheet. */
const COMPACT_QUERY = '(max-width: 575.98px)';
/** Reply levels that get their own indent; deeper replies share the last one and show a level badge. */
const MAX_DEPTH = 8;
const MAX_DEPTH_COMPACT = 5;
/** Live events are applied in batches, so a busy thread rebuilds the tree a few times a second at most. */
const LIVE_BATCH_MS = 300;
/** How long a live-updated comment keeps its highlight. */
const FRESH_MS = 4000;
/** How long a typing tick keeps the indicator up when no comment follows. */
const TYPING_TTL_MS = 8000;

@Component({
   selector: 'regor-thread-view',
   templateUrl: './thread-view.component.html',
   styleUrls: ['./thread-view.component.scss'],
   imports: [
      ForumGlyphComponent,
      LoadingDecoratorComponent,
      ThreadCommentComponent,
      UiButtonComponent,
      FaIconComponent,
      VirtualRowDirective,
      DatePipe,
      FormatToNowPipe,
   ],
})
export class ThreadViewComponent implements OnInit {
   private readonly activatedRoute = inject(ActivatedRoute);
   private readonly threadDataService = inject(ThreadDataService);
   private readonly destroyRef = inject(DestroyRef);
   private readonly compactQuery = window.matchMedia(COMPACT_QUERY);
   /** Phones get a shallower tree so replies keep a readable width. */
   public readonly compact = signal(this.compactQuery.matches);
   public readonly maxDepth = computed(() => (this.compact() ? MAX_DEPTH_COMPACT : MAX_DEPTH));

   private readonly store = inject(Store);
   private readonly liveData = inject(LiveDataService);
   private readonly injector = inject(Injector);
   private readonly freshTimers = new Set<ReturnType<typeof setTimeout>>();
   private typingTimer?: ReturnType<typeof setTimeout>;
   private readonly commentTypingTimers = new Map<string, ReturnType<typeof setTimeout>>();
   private readonly listHost = viewChild<ElementRef<HTMLElement>>('listHost');
   private readonly haystacks = new Map<string, string>();
   private readonly verticalHaystacks = new Map<string, string>();
   private chronologyQuery: Subscription | null = null;
   private pageQuery: Subscription | null = null;
   /** Bumped on every thread reset so late responses from a previous thread are ignored. */
   private generation = 0;
   private pageSize = MIN_PAGE_SIZE;

   // #region Loading state

   public readonly streamMonitor = createMonitorSignal();
   public readonly threadId = signal<string | undefined>(undefined);
   public readonly thread = signal<Thread | null>(null);
   public readonly roots = signal<CommentChronology[]>([]);
   public readonly nextCursor = signal<string | null>(null);
   public readonly loadingMore = signal(false);
   public readonly loadError = signal(false);
   /** Set when the user asks for every remaining page instead of paging with the viewport. */
   public readonly fetchAllRequested = signal(false);
   public readonly fetchingAll = computed(() => this.fetchAllRequested() && this.nextCursor() !== null);
   private readonly externalDereferer = this.store.selectSignal(GenericState.getExternalDereferer);
   public readonly originalUrl = computed(() => {
      const link = this.thread()?.link;
      if (!link) {
         return null;
      }
      return this.externalDereferer() ? dereferLink(link) : link;
   });
   public readonly progress = computed(() => {
      if (!this.nextCursor()) {
         return 100;
      }
      const total = this.totalComments();
      return total > 0 ? Math.min(99, Math.round((this.rows().length / total) * 100)) : 0;
   });

   // #endregion Loading state

   // #region Live updates

   /** The thread currently has a Disqus live stream. It can change while the page is open. */
   public readonly isLive = computed(() => {
      const threadId = this.threadId();
      return !!threadId && this.liveData.liveThreadIds().has(threadId);
   });
   /** Live comments that cannot be placed yet: their parent, or the end of the thread, has not been loaded. */
   public readonly pendingLive = signal<Comment[]>([]);

   /** Someone is typing a comment in this thread. Cleared when a comment arrives or after a short timeout. */
   public readonly typing = signal(false);
   /** Comments that someone is replying to right now, from typing ticks that carry a comment id. */
   public readonly typingCommentIds = signal<ReadonlySet<string>>(new Set());
   /** Comments that arrived live and were placed into the tree during this visit. */
   public readonly liveAdded = signal(0);
   /** Comments that were just changed live (new, or with a new vote); highlighted for a few seconds. */
   public readonly freshKeys = signal<ReadonlySet<string>>(new Set());
   /** The server's count is from page load time, so live additions are added on top of it. */
   public readonly totalComments = computed(() =>
      Math.max((this.thread()?.commentCount ?? 0) + this.liveAdded(), this.rows().length),
   );

   // #endregion Live updates

   // #region Rows and search

   public readonly rows = computed(() => flattenChronology(this.roots()));
   public readonly rawQuery = signal('');
   public readonly normalizedQuery = computed(() => normalizeSearchText(this.rawQuery().trim()));
   public readonly onlyMatches = signal(false);
   /** Looks for words spelled one letter per line instead of the regular text. */
   public readonly verticalMode = signal(false);
   /** Position inside `matchingIndices`, used for prev/next navigation. */
   public readonly activeMatch = signal(0);
   public readonly highlightTerms = computed(() => {
      const term = this.rawQuery().trim();
      return term && !this.verticalMode() ? [term] : null;
   });
   public readonly matchingIndices = computed(() => {
      const vertical = this.verticalMode();
      const query = vertical ? this.normalizedQuery().replace(/\s+/g, '') : this.normalizedQuery();
      if (!query) {
         return [] as number[];
      }
      const matches: number[] = [];
      this.rows().forEach((row, index) => {
         if (this.haystack(row, vertical).includes(query)) {
            matches.push(index);
         }
      });
      return matches;
   });
   public readonly matchKeys = computed(() => {
      const rows = this.rows();
      return new Set(this.matchingIndices().map((index) => rows[index].key));
   });
   public readonly flatMode = computed(() => this.onlyMatches() && this.normalizedQuery().length > 0);
   /** Branches the user folded. Ignored while searching so that every match stays reachable. */
   public readonly collapsed = signal<ReadonlySet<string>>(new Set());
   public readonly displayRows = computed(() => {
      const rows = this.rows();
      if (this.normalizedQuery()) {
         return this.onlyMatches() ? this.matchingIndices().map((index) => rows[index]) : rows;
      }
      const collapsed = this.collapsed();
      if (collapsed.size === 0) {
         return rows;
      }
      const visible: ChronologyRow[] = [];
      let hiddenBelow = -1;
      for (const row of rows) {
         if (hiddenBelow >= 0 && row.depth > hiddenBelow) {
            continue;
         }
         hiddenBelow = -1;
         visible.push(row);
         if (row.replyCount > 0 && collapsed.has(row.key)) {
            hiddenBelow = row.depth;
         }
      }
      return visible;
   });
   public readonly activeKey = computed(() => {
      const matches = this.matchingIndices();
      if (matches.length === 0) {
         return null;
      }
      return this.rows()[matches[this.currentMatchPosition()]]?.key ?? null;
   });
   public readonly matchLabel = computed(() => {
      if (!this.normalizedQuery()) {
         return '';
      }
      const count = this.matchingIndices().length;
      return count > 0 ? `${this.currentMatchPosition() + 1} / ${count}` : 'Nincs találat';
   });
   /** Search only sees the loaded pages, so tell the user when more exist. */
   public readonly searchIsPartial = computed(() => this.normalizedQuery().length > 0 && this.nextCursor() !== null);

   // #endregion Rows and search

   // #region Virtualization

   public readonly virtualizer = signal<Virtualizer<Window, Element> | null>(null);
   public readonly virtualItems = signal<VirtualItem[]>([]);
   public readonly totalSize = signal(0);
   /** Document offset of the list, which the window virtualizer has to account for. */
   public readonly scrollMargin = signal(0);
   private readonly visibleEnd = signal(-1);

   // #endregion Virtualization

   // #region Constructors (1)

   constructor() {
      this.destroyRef.onDestroy(() => {
         this.cancelRequests();
         this.freshTimers.forEach((timer) => clearTimeout(timer));
         this.resetTyping();
      });

      afterNextRender(() => {
         const virtualizer: Virtualizer<Window, Element> = new Virtualizer<Window, Element>({
            count: 0,
            overscan: OVERSCAN_ROWS,
            estimateSize: () => ROW_ESTIMATE_PX,
            getScrollElement: () => window,
            getItemKey: (index) => index,
            observeElementRect: observeWindowRect,
            observeElementOffset: observeWindowOffset,
            scrollToFn: windowScroll,
            onChange: () => this.syncRange(virtualizer),
         });
         const unmount = virtualizer._didMount();
         virtualizer._willUpdate();
         this.virtualizer.set(virtualizer);
         this.destroyRef.onDestroy(() => {
            unmount();
            this.virtualizer.set(null);
         });
         fromEvent(window, 'resize')
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.syncScrollMargin());
         fromEvent(this.compactQuery, 'change')
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.compact.set(this.compactQuery.matches));
      });

      // The list moves whenever the loader or the thread header changes height, so re-measure after those renders.
      afterRenderEffect(() => {
         void this.streamMonitor().isActive;
         void this.thread();
         void this.roots();
         untracked(() => this.syncScrollMargin());
      });

      effect(() => {
         const virtualizer = this.virtualizer();
         if (!virtualizer) {
            return;
         }
         const rows = this.displayRows();
         const scrollMargin = this.scrollMargin();
         virtualizer.setOptions({
            ...virtualizer.options,
            count: rows.length,
            getItemKey: (index: number) => rows[index]?.key ?? index,
            scrollMargin,
         });
         virtualizer._willUpdate();
         untracked(() => this.syncRange(virtualizer));
      });

      // Paging follows the viewport: fetch the next page only once the visible rows reach the loaded end,
      // or keep going until the end when the user asked for everything.
      effect(() => {
         const cursor = this.nextCursor();
         if (!cursor || !this.virtualizer() || this.loadError() || this.loadingMore()) {
            return;
         }
         const atEnd = this.visibleEnd() >= this.displayRows().length - 1 - EDGE_ROWS;
         if (this.fetchAllRequested() || atEnd) {
            untracked(() => this.loadMore());
         }
      });

      // Stream only while the thread is live, and follow it when it turns live or stops being live.
      effect((onCleanup) => {
         const threadId = this.threadId();
         if (!threadId || !this.isLive()) {
            return;
         }
         const subscription = untracked(() => this.startLiveStream(threadId));
         onCleanup(() => {
            subscription.unsubscribe();
            this.resetTyping();
            this.liveData.leaveThread(threadId);
         });
      });

      // Pending comments get another chance whenever more of the thread has been loaded.
      effect(() => {
         void this.thread();
         void this.nextCursor();
         void this.roots();
         untracked(() => this.flushPending());
      });
   }

   // #endregion Constructors (1)

   // #region Public Methods

   public cleanChronology() {
      this.resetState();
      this.thread.set(null);
   }

   public ngOnInit() {
      this.activatedRoute.queryParams
         .pipe(
            map((qp) => qp.threadId),
            takeUntilDestroyed(this.destroyRef),
         )
         .subscribe((threadId) => {
            if (threadId) {
               this.threadId.set(threadId);
               this.showThreadChronology(threadId);
            } else {
               this.cleanChronology();
            }
         });
   }

   public showThreadChronology(threadId: string) {
      this.resetState();
      this.thread.set(null);
      this.pageSize = this.viewportPageSize();
      const generation = this.generation;
      this.chronologyQuery = this.threadDataService
         .getThreadCronology(threadId, this.pageSize)
         .pipe(monitorSignal(this.streamMonitor))
         .subscribe((page) => {
            if (generation !== this.generation) {
               return;
            }
            this.thread.set(page.thread);
            this.roots.set(page.chronology);
            this.nextCursor.set(page.nextCursor);
         });
   }

   public loadMore() {
      const threadId = this.threadId();
      const cursor = this.nextCursor();
      if (!threadId || !cursor || this.loadingMore()) {
         return;
      }
      const generation = this.generation;
      this.loadingMore.set(true);
      this.loadError.set(false);
      this.pageQuery?.unsubscribe();
      const limit = this.fetchAllRequested() ? MAX_PAGE_SIZE : this.pageSize;
      this.pageQuery = this.threadDataService
         .getThreadCronology(threadId, limit, cursor)
         .pipe(
            finalize(() => {
               if (generation === this.generation) {
                  this.loadingMore.set(false);
               }
            }),
         )
         .subscribe({
            next: (page) => {
               if (generation !== this.generation) {
                  return;
               }
               this.roots.update((roots) => [...roots, ...page.chronology]);
               this.nextCursor.set(page.nextCursor);
            },
            error: () => {
               if (generation === this.generation) {
                  this.loadError.set(true);
               }
            },
         });
   }

   public onQueryInput(event: Event) {
      this.rawQuery.set((event.target as HTMLInputElement).value);
      this.activeMatch.set(0);
   }

   public onSearchEnter(event: Event) {
      event.preventDefault();
      this.stepMatch((event as KeyboardEvent).shiftKey ? -1 : 1);
   }

   public clearSearch() {
      this.rawQuery.set('');
      this.activeMatch.set(0);
      this.onlyMatches.set(false);
   }

   public startFetchAll() {
      this.fetchAllRequested.set(true);
      this.loadError.set(false);
   }

   public stopFetchAll() {
      this.fetchAllRequested.set(false);
   }

   public toggleCollapse(key: string) {
      this.collapsed.update((current) => {
         const next = new Set(current);
         if (!next.delete(key)) {
            next.add(key);
         }
         return next;
      });
   }

   /** Collapse is ignored while searching, so a row only counts as folded outside of a search. */
   public isCollapsed(row: ChronologyRow): boolean {
      return !this.normalizedQuery() && this.collapsed().has(row.key);
   }

   /** How many indent columns a row gets: none in flat match mode, otherwise its depth up to the cap. */
   public columnsFor(row: ChronologyRow): number {
      return this.flatMode() ? 0 : Math.min(row.depth, this.maxDepth());
   }

   /**
    * Whether the line in the row's connector column runs below the row. Past the cap, that column is shared by every
    * level from the cap down, so it also continues while any of those ancestors has later siblings.
    */
   public connectorContinues(row: ChronologyRow, cols: number): boolean {
      return !row.isLast || row.trail.slice(cols - 1).some(Boolean);
   }

   public toggleOnlyMatches() {
      this.onlyMatches.update((value) => !value);
   }

   public toggleVertical() {
      this.verticalMode.update((value) => !value);
      this.activeMatch.set(0);
   }

   public stepMatch(delta: number) {
      const matches = this.matchingIndices();
      if (matches.length === 0) {
         return;
      }
      const position = (this.currentMatchPosition() + delta + matches.length) % matches.length;
      this.activeMatch.set(position);
      this.virtualizer()?.scrollToIndex(this.onlyMatches() ? position : matches[position], { align: 'center' });
   }

   // #endregion Public Methods

   // #region Private Methods

   private currentMatchPosition(): number {
      return Math.min(this.activeMatch(), Math.max(this.matchingIndices().length - 1, 0));
   }

   // #region Live stream

   private startLiveStream(threadId: string): Subscription {
      // Only this thread's events are sent to the thread room; the filters stay as a guard for shared subjects.
      void this.liveData.joinThread(threadId).catch(() => undefined);
      const stream = new Subscription();
      stream.add(
         merge(
            this.liveData.commentEvents.pipe(
               filter((comment) => String(comment.threadBody?.threadId) === threadId),
               map((comment): ThreadLiveItem => ({ kind: 'comment', comment })),
            ),
            this.liveData.voteEvents.pipe(
               filter((vote) => String(vote.threadId) === threadId),
               map((vote): ThreadLiveItem => ({ kind: 'vote', vote })),
            ),
         )
            .pipe(
               bufferTime(LIVE_BATCH_MS),
               filter((batch) => batch.length > 0),
            )
            .subscribe((batch) => this.applyLive(batch)),
      );
      stream.add(
         this.liveData.tickEvents
            .pipe(filter((tick) => tick.eventType === 'TYPING' && String(tick.threadId) === threadId))
            .subscribe((tick) => {
               if (tick.commentId) {
                  this.showCommentTyping(String(tick.commentId));
               } else {
                  this.showTyping();
               }
            }),
      );
      return stream;
   }

   private showTyping() {
      this.typing.set(true);
      clearTimeout(this.typingTimer);
      this.typingTimer = setTimeout(() => this.clearTyping(), TYPING_TTL_MS);
   }

   private clearTyping() {
      clearTimeout(this.typingTimer);
      this.typingTimer = undefined;
      this.typing.set(false);
   }

   private showCommentTyping(commentId: string) {
      clearTimeout(this.commentTypingTimers.get(commentId));
      this.commentTypingTimers.set(
         commentId,
         setTimeout(() => this.clearCommentTyping(commentId), TYPING_TTL_MS),
      );
      this.typingCommentIds.update((ids) => new Set(ids).add(commentId));
   }

   private clearCommentTyping(commentId: string) {
      clearTimeout(this.commentTypingTimers.get(commentId));
      this.commentTypingTimers.delete(commentId);
      this.typingCommentIds.update((ids) => {
         if (!ids.has(commentId)) {
            return ids;
         }
         const next = new Set(ids);
         next.delete(commentId);
         return next;
      });
   }

   private resetTyping() {
      this.clearTyping();
      this.commentTypingTimers.forEach((timer) => clearTimeout(timer));
      this.commentTypingTimers.clear();
      this.typingCommentIds.set(new Set());
   }

   private applyLive(batch: ThreadLiveItem[]) {
      const votes = new Map<string, Vote[]>();
      const comments: Comment[] = [];
      for (const item of batch) {
         if (item.kind === 'comment') {
            comments.push(item.comment);
         } else {
            votes.set(item.vote.commentId, [...(votes.get(item.vote.commentId) ?? []), item.vote]);
         }
      }

      if (votes.size > 0) {
         this.applyLiveVotes(votes);
      }
      if (comments.length > 0) {
         this.clearTyping();
         comments.forEach((comment) => {
            if (comment.parentCommentId) {
               this.clearCommentTyping(String(comment.parentCommentId));
            }
         });
         this.pendingLive.update((pending) => {
            const merged = new Map(pending.map((comment) => [comment.commentBody.disqusId, comment]));
            comments.forEach((comment) => {
               const id = comment.commentBody.disqusId;
               merged.set(id, merged.get(id) ?? comment);
            });
            return [...merged.values()];
         });
         this.flushPending();
      }
   }

   private applyLiveVotes(votes: Map<string, Vote[]>) {
      const patches = new Map<string, (comment: Comment) => Comment>();
      votes.forEach((list, commentId) => patches.set(commentId, (comment) => list.reduce(applyVote, comment)));
      const current = this.roots();
      const next = patchChronologyComments(current, patches);
      if (next === current) {
         return;
      }
      const loaded = new Set(this.rows().map((row) => row.key));
      this.roots.set(next);
      this.markFresh([...votes.keys()].filter((commentId) => loaded.has(commentId)));
   }

   /**
    * Places pending live comments into the tree, keeping the order the page already uses.
    * - A reply whose parent is loaded goes under it, in time order.
    * - A reply whose parent is not loaded needs the rest of the thread, so everything is fetched.
    * - A root comment is the newest of the thread. When roots are listed newest first (the API's default), it goes to
    *   the top right away. When they are listed oldest first, it belongs after the last page, so it waits for it.
    * - Once everything is loaded, a comment with a missing parent is shown as a root rather than dropped.
    */
   private flushPending() {
      const pending = this.pendingLive();
      if (pending.length === 0 || this.thread() === null) {
         return;
      }
      const complete = this.nextCursor() === null;
      const known = new Set(this.rows().map((row) => row.key));
      const byTime = [...pending].sort(
         (a, b) => new Date(a.commentBody.time).getTime() - new Date(b.commentBody.time).getTime(),
      );
      const remaining: Comment[] = [];
      const placed: string[] = [];
      let roots = this.roots();
      // Read from the loaded data, so a different server order keeps working. Roots default to newest first.
      const rootOrder = detectOrder(roots) ?? 'desc';
      const replyOrder = detectReplyOrder(roots) ?? 'asc';
      let needsAll = false;

      for (const comment of byTime) {
         const id = comment.commentBody.disqusId;
         if (known.has(id)) {
            continue;
         }
         const parentId = comment.parentCommentId ? String(comment.parentCommentId) : null;
         let next: CommentChronology[] | null = null;
         if (parentId && known.has(parentId)) {
            next = insertChronologyReply(roots, parentId, comment, replyOrder);
         } else if (complete || (!parentId && fitsLoadedRoots(roots, comment, rootOrder))) {
            next = insertChronologyRoot(roots, comment, rootOrder);
         } else if (parentId) {
            needsAll = true;
         }
         if (next) {
            roots = next;
            known.add(id);
            placed.push(id);
         } else {
            remaining.push(comment);
         }
      }

      if (placed.length > 0) {
         this.keepScrollPosition(() => this.roots.set(roots));
         this.liveAdded.update((count) => count + placed.length);
         this.markFresh(placed);
      }
      if (remaining.length !== pending.length) {
         this.pendingLive.set(remaining);
      }
      if (needsAll) {
         this.startFetchAll();
      }
   }

   /** Keeps what the user is reading in place when rows are inserted above it. At the top of the list nothing is held. */
   private keepScrollPosition(update: () => void) {
      const virtualizer = this.virtualizer();
      const scrollY = window.scrollY;
      const firstVisible =
         virtualizer && scrollY > this.scrollMargin()
            ? virtualizer.getVirtualItems().find((item) => item.end > scrollY)
            : undefined;
      const anchor = firstVisible && firstVisible.index > 0 ? firstVisible : undefined;
      const anchorKey = anchor ? this.displayRows()[anchor.index]?.key : undefined;
      update();
      if (!virtualizer || !anchor || !anchorKey) {
         return;
      }
      afterNextRender(
         () => {
            const index = this.displayRows().findIndex((row) => row.key === anchorKey);
            if (index < 0) {
               return;
            }
            virtualizer.getVirtualItems();
            const start = virtualizer.measurementsCache[index]?.start;
            if (start !== undefined && Math.abs(start - anchor.start) > 1) {
               window.scrollBy(0, start - anchor.start);
            }
         },
         { injector: this.injector },
      );
   }

   private markFresh(keys: string[]) {
      if (keys.length === 0) {
         return;
      }
      this.freshKeys.update((current) => new Set([...current, ...keys]));
      const timer = setTimeout(() => {
         this.freshTimers.delete(timer);
         this.freshKeys.update((current) => {
            const next = new Set(current);
            keys.forEach((key) => next.delete(key));
            return next;
         });
      }, FRESH_MS);
      this.freshTimers.add(timer);
   }

   // #endregion Live stream

   private haystack(row: ChronologyRow, vertical: boolean): string {
      const cache = vertical ? this.verticalHaystacks : this.haystacks;
      let text = cache.get(row.key);
      if (text === undefined) {
         text = vertical ? verticalSearchText(row.comment) : commentSearchText(row.comment);
         cache.set(row.key, text);
      }
      return text;
   }

   private syncRange(virtualizer: Virtualizer<Window, Element>) {
      const items = virtualizer.getVirtualItems();
      this.virtualItems.set(items);
      this.totalSize.set(virtualizer.getTotalSize());
      // `range` excludes overscan, so it is what the user actually sees.
      this.visibleEnd.set(virtualizer.range?.endIndex ?? -1);
   }

   /** Page size scales with how many rows the screen shows, within the API's limits. */
   private viewportPageSize(): number {
      const rowsPerViewport = Math.ceil(window.innerHeight / ROW_ESTIMATE_PX);
      return Math.min(MAX_PAGE_SIZE, Math.max(MIN_PAGE_SIZE, rowsPerViewport * PAGE_VIEWPORTS));
   }

   private syncScrollMargin() {
      const host = this.listHost()?.nativeElement;
      if (!host) {
         return;
      }
      const margin = Math.round(host.getBoundingClientRect().top + window.scrollY);
      if (margin !== untracked(() => this.scrollMargin())) {
         this.scrollMargin.set(margin);
      }
   }

   private cancelRequests() {
      this.chronologyQuery?.unsubscribe();
      this.pageQuery?.unsubscribe();
      this.generation++;
   }

   private resetState() {
      this.cancelRequests();
      this.roots.set([]);
      this.nextCursor.set(null);
      this.loadingMore.set(false);
      this.loadError.set(false);
      this.fetchAllRequested.set(false);
      this.pendingLive.set([]);
      this.liveAdded.set(0);
      this.freshKeys.set(new Set());
      this.resetTyping();
      this.collapsed.set(new Set());
      this.haystacks.clear();
      this.verticalHaystacks.clear();
      this.verticalMode.set(false);
      this.rawQuery.set('');
      this.activeMatch.set(0);
      this.onlyMatches.set(false);
   }

   // #endregion Private Methods
}

