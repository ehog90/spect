import {
   Component,
   DestroyRef,
   ElementRef,
   HostListener,
   afterNextRender,
   afterRenderEffect,
   computed,
   effect,
   inject,
   signal,
   untracked,
   viewChild,
   ChangeDetectorRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { VirtualRowDirective } from '@app/directives/virtual-row.directive';
import { COMMENT_SEARCH_PAGE_SIZE, CommentSearchContext } from '@app/entities/comment-search-context';
import { Comment } from '@app/types/comment.type';
import { buildBeforeCursor } from '@app/utils/comment-cursor';
import { countLines } from '@app/utils/text';
import { commentSearchText, normalizeSearchText } from '@helpers/chronology.helper';
import { positiveTexts } from '@helpers/comment-query.helper';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { CommentDataService } from '@services/data/comment-data.service';
import { SavedSearchDataService } from '@services/data/saved-search-data.service';
import { ModalWindowService } from '@services/modal-window.service';
import { ToastService } from '@services/toast.service';
import { ViewportObserverService } from '@services/viewport-observer.service';
import { AppScrollService } from '@services/app-scroll.service';
import {
   elementScroll,
   observeElementOffset,
   observeElementRect,
   VirtualItem,
   Virtualizer,
} from '@tanstack/virtual-core';
import { fromEvent, merge, Subject, Subscription } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { filter, finalize, map, switchMap, take } from 'rxjs/operators';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { FormsModule } from '@angular/forms';
import { ForumBadgeComponent } from '../../forum-badge/forum-badge.component';
import { UserBadgeComponent } from '../../user-badge/user-badge.component';
import { UiUserSearchComponent } from '../../ui/search/ui-user-search.component';
import { UiForumSearchComponent } from '../../ui/search/ui-forum-search.component';
import { CommentComponent } from '../../comment/comment.component';
import { UiButtonComponent } from '../../ui/button/ui-button.component';
import { SaveSearchDialogComponent } from '../save-search-dialog/save-search-dialog.component';
import { CommentQueryBuilderComponent } from '../comment-query-builder/comment-query-builder.component';
import { CommentQueryViewComponent } from '../comment-query-view/comment-query-view.component';

const ROW_ESTIMATE_PX = 190;
const OVERSCAN_ROWS = 4;
/** Keeps the top of the list clear of the fixed header and the sticky status bar after a filter change. */
const LIST_TOP_CLEARANCE_PX = 150;

@UntilDestroy()
@Component({
   selector: 'regor-comment-search',
   templateUrl: './comment-search.component.html',
   styleUrls: ['./comment-search.component.scss'],
   imports: [
      FaIconComponent,
      FormsModule,
      RouterLink,
      ForumBadgeComponent,
      UserBadgeComponent,
      UiUserSearchComponent,
      UiForumSearchComponent,
      CommentComponent,
      UiButtonComponent,
      VirtualRowDirective,
      CommentQueryViewComponent,
   ],
})
export class CommentSearchComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly activatedRoute = inject(ActivatedRoute);
   private readonly router = inject(Router);
   private readonly cdr = inject(ChangeDetectorRef);
   private readonly viewportObserver = inject(ViewportObserverService);
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly savedSearchDataService = inject(SavedSearchDataService);
   private readonly toastService = inject(ToastService);
   private readonly appScroll = inject(AppScrollService);

   // #region Properties (6)

   public commentSearchSubscription: Subscription | null = null;
   public countLines = countLines;
   public readonly results = signal<Comment[] | null>(null);
   /** True once a page came back short, so there is nothing left to load. */
   public readonly exhausted = signal(false);
   public readonly skeletonRows = [0, 1, 2];
   /** The server's plain-text `400` reason when it rejected the search. */
   public readonly rejection = signal<string | null>(null);
   public searchContext = CommentSearchContext.create();
   public searchTriggered$ = new Subject<string>();
   public streamMonitor = createMonitorSignal();

   // #endregion Properties (6)

   // #region Quick filter

   public readonly filterText = signal('');
   /** The search terms as they were when the search started, so editing the form does not change the highlights. */
   private searchedContext = this.searchContext;
   private readonly searchedTerms = signal<string[]>([]);
   private readonly normalizedFilter = computed(() => normalizeSearchText(this.filterText().trim()));
   private readonly haystacks = new WeakMap<Comment, string>();
   public readonly filteredResults = computed(() => {
      const results = this.results() ?? [];
      const query = this.normalizedFilter();
      return query ? results.filter((comment) => this.haystack(comment).includes(query)) : results;
   });
   public readonly highlightTerms = computed(() => (this.filterText().trim() ? null : this.searchedTerms()));

   // #endregion Quick filter

   // #region Paging

   /** Only rendered while idle, so every finished page registers a fresh observation. */
   private readonly sentinel = viewChild<ElementRef<HTMLElement>>('sentinel');
   /** Cursor of the oldest loaded comment; the next page continues after it. */
   private readonly cursor = computed(() => {
      const last = this.results()?.at(-1);
      return last ? buildBeforeCursor(last.commentBody.time, last.commentBody.disqusId) : undefined;
   });

   // #endregion Paging

   // #region Virtualization

   private readonly listHost = viewChild<ElementRef<HTMLElement>>('listHost');
   private readonly layoutHost = viewChild<ElementRef<HTMLElement>>('layoutHost');
   public readonly virtualizer = signal<Virtualizer<HTMLElement, Element> | null>(null);
   public readonly virtualItems = signal<VirtualItem[]>([]);
   public readonly totalSize = signal(0);
   /** Document offset of the list, which the window virtualizer has to account for. */
   public readonly scrollMargin = signal(0);

   // #endregion Virtualization

   // #region Constructors (1)

   constructor() {
      inject(DestroyRef).onDestroy(() => this.cancelSearch());
      this.setupVirtualizer();

      merge(this.activatedRoute.queryParamMap.pipe(map((params) => params.get('s'))), this.searchTriggered$)
         .pipe(
            filter((x): x is string => !!x),
            untilDestroyed(this),
         )
         .subscribe((base64searchContext) => {
            this.searchContext = CommentSearchContext.fromBase64(base64searchContext);
            this.searchContext.l = COMMENT_SEARCH_PAGE_SIZE;
            // Later pages must keep using the criteria of this search, not whatever the form is edited to meanwhile.
            this.searchedContext = CommentSearchContext.fromBase64(this.searchContext.toBase64());
            this.searchedTerms.set(positiveTexts(this.searchContext.textQuery()));
            this.rejection.set(null);
            this.filterText.set('');
            this.exhausted.set(false);
            this.results.set([]);
            this.cdr.markForCheck();
            this.cancelSearch();
            this.loadMore();
         });

      effect((onCleanup) => {
         const sentinel = this.sentinel()?.nativeElement;
         if (sentinel) {
            onCleanup(
               this.viewportObserver.whenNearViewport(sentinel, () => this.loadMore()) ?? (() => undefined),
            );
         }
      });
   }

   // #endregion Constructors (1)

   // #region Public Methods (5)

   /** Loads the next page; the stream is closed as soon as the page is full. */
   public loadMore() {
      if (!this.results() || this.exhausted() || this.streamMonitor().isActive) {
         return;
      }
      let received = 0;
      this.commentSearchSubscription = this.commentDataService
         .searchCommentsV2EventStream(this.searchedContext, this.cursor())
         .pipe(
            take(COMMENT_SEARCH_PAGE_SIZE),
            monitorSignal(this.streamMonitor),
            finalize(() => this.streamMonitor.setInactive()),
            untilDestroyed(this),
         )
         .subscribe({
            next: (result) => {
               received++;
               this.results.update((results) => (results ? [...results, result] : results));
            },
            // The monitor keeps the error for the retry button; a rejected query also gets the server's reason.
            error: () => {
               const context = this.searchedContext;
               void this.commentDataService.searchCommentsV2FailureReason(context).then((reason) => {
                  if (context === this.searchedContext) this.rejection.set(reason);
               });
            },
            complete: () => {
               if (received < COMMENT_SEARCH_PAGE_SIZE) {
                  this.exhausted.set(true);
               }
            },
         });
   }

   // Closes the event stream so the server stops working on abandoned queries.
   @HostListener('window:pagehide')
   public cancelSearch() {
      this.commentSearchSubscription?.unsubscribe();
      this.commentSearchSubscription = null;
   }

   public onFilterInput(event: Event) {
      this.filterText.set((event.target as HTMLInputElement).value);
      if (this.appScroll.scrollTop > this.scrollMargin()) {
         this.appScroll.scrollTo({ top: Math.max(0, this.scrollMargin() - LIST_TOP_CLEARANCE_PX) });
      }
   }

   public clearFilter() {
      this.filterText.set('');
   }

   public insertEsz() {
      this.searchContext.insertText('É\nS\nZ');
   }

   /** Opens the compound search modal with the current text query; saving runs the search with the built query. */
   public openQueryBuilder() {
      const dialog = this.modalWindowService.showModalWindow<CommentQueryBuilderComponent>(
         CommentQueryBuilderComponent,
         {
            query: this.searchContext.textQuery(),
            userIds: this.searchContext.u.filter(Boolean),
            forumIds: this.searchContext.f.filter(Boolean),
         },
         'lg',
         'Összetett keresés',
         false,
      );
      dialog.save.pipe(take(1)).subscribe((query) => {
         this.searchContext.setQuery(query);
         this.cdr.markForCheck();
         this.search();
      });
   }

   /** Drops the compound query and goes back to the textbox. */
   public clearCompound() {
      this.searchContext.setQuery(null);
   }

   public saveSearch() {
      if (!this.searchContext.saveable) {
         return;
      }
      const query = this.searchContext.toSavedQuery();
      const dialog = this.modalWindowService.showModalWindow<SaveSearchDialogComponent>(
         SaveSearchDialogComponent,
         { query },
         'md',
         'Keresés mentése',
         false,
      );
      dialog.save
         .pipe(
            take(1),
            switchMap((name) => this.savedSearchDataService.saveSearch({ name, query })),
         )
         .subscribe(({ search, created }) =>
            created
               ? this.toastService.success(`„${search.name}” elmentve.`, 'Mentett keresés')
               : this.toastService.info(`Ez a keresés már el van mentve: „${search.name}”.`, 'Mentett keresés'),
         );
   }

   public search() {
      if (!this.searchContext.validForSearch) {
         return;
      }
      const searchParam = this.searchContext.toBase64();
      if (this.activatedRoute.snapshot.queryParamMap.get('s') === searchParam) {
         // The URL won't change, so the route won't re-emit: re-run the same query directly.
         this.searchTriggered$.next(searchParam);
      } else {
         this.router.navigate(['./comment-search'], { queryParams: { s: searchParam } });
      }
   }

   public trackByForumId(index: number, str: string): string {
      return str;
   }

   public trackById(index: number): number {
      return index;
   }

   public trackByUserId(index: number, str: string): string {
      return str;
   }

   // #endregion Public Methods (5)

   private haystack(comment: Comment): string {
      let text = this.haystacks.get(comment);
      if (text === undefined) {
         text = commentSearchText(comment);
         this.haystacks.set(comment, text);
      }
      return text;
   }

   private setupVirtualizer() {
      const destroyRef = inject(DestroyRef);

      afterNextRender(() => {
         const virtualizer: Virtualizer<HTMLElement, Element> = new Virtualizer<HTMLElement, Element>({
            count: 0,
            overscan: OVERSCAN_ROWS,
            estimateSize: () => ROW_ESTIMATE_PX,
            getScrollElement: () => this.appScroll.element,
            getItemKey: (index) => index,
            observeElementRect,
            observeElementOffset,
            scrollToFn: elementScroll,
            onChange: () => this.syncRange(virtualizer),
         });
         const unmount = virtualizer._didMount();
         virtualizer._willUpdate();
         this.virtualizer.set(virtualizer);

         // Anything above the list (hero, the stacked filter panel) can change its document offset.
         const layout = this.layoutHost()?.nativeElement;
         const observer = layout ? new ResizeObserver(() => this.syncScrollMargin()) : null;
         if (layout) {
            observer?.observe(layout);
         }
         fromEvent(window, 'resize')
            .pipe(takeUntilDestroyed(destroyRef))
            .subscribe(() => this.syncScrollMargin());

         destroyRef.onDestroy(() => {
            observer?.disconnect();
            unmount();
            this.virtualizer.set(null);
         });
      });

      afterRenderEffect(() => {
         void this.listHost();
         untracked(() => this.syncScrollMargin());
      });

      effect(() => {
         const virtualizer = this.virtualizer();
         if (!virtualizer) {
            return;
         }
         const rows = this.filteredResults();
         const scrollMargin = this.scrollMargin();
         virtualizer.setOptions({
            ...virtualizer.options,
            count: rows.length,
            getItemKey: (index: number) => rows[index]?.commentBody?.disqusId ?? index,
            scrollMargin,
         });
         virtualizer._willUpdate();
         untracked(() => this.syncRange(virtualizer));
      });
   }

   private syncRange(virtualizer: Virtualizer<HTMLElement, Element>) {
      this.virtualItems.set(virtualizer.getVirtualItems());
      this.totalSize.set(virtualizer.getTotalSize());
   }

   private syncScrollMargin() {
      const host = this.listHost()?.nativeElement;
      if (!host) {
         return;
      }
      const margin = Math.round(this.appScroll.offsetTop(host));
      if (margin !== untracked(() => this.scrollMargin())) {
         this.scrollMargin.set(margin);
      }
   }
}
