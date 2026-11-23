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
import { CommentSearchContext } from '@app/entities/comment-search-context';
import { CommentSearchState } from '@app/store/comment-search/comment-search.state';
import { SetCommentSearchLimit } from '@app/store/comment-search/comment-search.actions';
import { Store } from '@ngxs/store';
import { Comment } from '@app/types/comment.type';
import { countLines } from '@app/utils/text';
import { commentSearchText, normalizeSearchText } from '@helpers/chronology.helper';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { CommentDataService } from '@services/data/comment-data.service';
import { SavedSearchDataService } from '@services/data/saved-search-data.service';
import { ModalWindowService } from '@services/modal-window.service';
import { ToastService } from '@services/toast.service';
import {
   observeWindowOffset,
   observeWindowRect,
   VirtualItem,
   Virtualizer,
   windowScroll,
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
import { RangeSelectorComponent } from '../../range-selector/range-selector.component';
import { CommentComponent } from '../../comment/comment.component';
import { UiButtonComponent } from '../../ui/button/ui-button.component';
import { UiSegmentedComponent, UiSegmentedOption } from '../../ui/segmented/ui-segmented.component';
import { SaveSearchDialogComponent } from '../save-search-dialog/save-search-dialog.component';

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
      RangeSelectorComponent,
      CommentComponent,
      UiButtonComponent,
      UiSegmentedComponent,
      VirtualRowDirective,
   ],
})
export class CommentSearchComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly activatedRoute = inject(ActivatedRoute);
   private readonly router = inject(Router);
   private readonly cdr = inject(ChangeDetectorRef);
   private readonly store = inject(Store);
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly savedSearchDataService = inject(SavedSearchDataService);
   private readonly toastService = inject(ToastService);

   // #region Properties (6)

   public commentSearchSubscription: Subscription | null = null;
   public countLines = countLines;
   public readonly results = signal<Comment[] | null>(null);
   public readonly skeletonRows = [0, 1, 2];
   public searchContext = this.createSearchContext();
   public searchTriggered$ = new Subject<string>();
   public streamMonitor = createMonitorSignal();
   public readonly opOptions: UiSegmentedOption[] = [
      { id: 'OR', label: 'Valamelyik', icon: ['fas', 'chevron-down'] },
      { id: 'AND', label: 'Mindegyik', icon: ['fas', 'chevron-up'] },
   ];

   // #endregion Properties (6)

   // #region Quick filter

   public readonly filterText = signal('');
   /** The search terms as they were when the search started, so editing the form does not change the highlights. */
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

   // #region Virtualization

   private readonly listHost = viewChild<ElementRef<HTMLElement>>('listHost');
   private readonly layoutHost = viewChild<ElementRef<HTMLElement>>('layoutHost');
   public readonly virtualizer = signal<Virtualizer<Window, Element> | null>(null);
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
            this.searchContext.l = this.store.selectSnapshot(CommentSearchState.getLimit);
            this.searchedTerms.set([...this.searchContext.t]);
            this.filterText.set('');
            this.results.set([]);
            this.cdr.markForCheck();
            this.cancelSearch();
            this.commentSearchSubscription = this.commentDataService
               .searchCommentsV2EventStream(this.searchContext)
               .pipe(
                  monitorSignal(this.streamMonitor),
                  finalize(() => this.streamMonitor.setInactive()),
                  untilDestroyed(this),
               )
               .subscribe((result) =>
                  this.results.update((results) => (results ? [...results, result] : results)),
               );
         });
   }

   // #endregion Constructors (1)

   // #region Public Methods (5)

   // Closes the event stream so the server stops working on abandoned queries.
   @HostListener('window:pagehide')
   public cancelSearch() {
      this.commentSearchSubscription?.unsubscribe();
      this.commentSearchSubscription = null;
   }

   public onFilterInput(event: Event) {
      this.filterText.set((event.target as HTMLInputElement).value);
      if (window.scrollY > this.scrollMargin()) {
         window.scrollTo({ top: Math.max(0, this.scrollMargin() - LIST_TOP_CLEARANCE_PX) });
      }
   }

   public clearFilter() {
      this.filterText.set('');
   }

   public insertEsz() {
      this.searchContext.insertText('É\nS\nZ');
   }

   public setLimit(limit: number) {
      this.searchContext.l = limit;
      this.store.dispatch(new SetCommentSearchLimit(limit));
   }

   public setOp(op: string) {
      this.searchContext.op = op as 'OR' | 'AND';
   }

   public saveSearch() {
      if (!this.searchContext.validForSearch) {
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

   private createSearchContext() {
      const context = CommentSearchContext.create();
      context.l = this.store.selectSnapshot(CommentSearchState.getLimit);
      return context;
   }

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

   private syncRange(virtualizer: Virtualizer<Window, Element>) {
      this.virtualItems.set(virtualizer.getVirtualItems());
      this.totalSize.set(virtualizer.getTotalSize());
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
}
