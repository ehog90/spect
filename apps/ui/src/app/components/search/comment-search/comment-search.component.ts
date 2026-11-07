import { Component, DestroyRef, HostListener, inject, signal, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommentSearchContext } from '@app/entities/comment-search-context';
import { CommentSearchState } from '@app/store/comment-search/comment-search.state';
import { SetCommentSearchLimit } from '@app/store/comment-search/comment-search.actions';
import { Store } from '@ngxs/store';
import { Comment } from '@app/types/comment.type';
import { countLines } from '@app/utils/text';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { CommentDataService } from '@services/data/comment-data.service';
import { merge, Subject, Subscription } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { filter, finalize, map } from 'rxjs/operators';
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

@UntilDestroy()
@Component({
   selector: 'regor-comment-search',
   templateUrl: './comment-search.component.html',
   styleUrls: ['./comment-search.component.scss'],
   imports: [
      FaIconComponent,
      FormsModule,
      ForumBadgeComponent,
      UserBadgeComponent,
      UiUserSearchComponent,
      UiForumSearchComponent,
      RangeSelectorComponent,
      CommentComponent,
      UiButtonComponent,
      UiSegmentedComponent,
   ],
})
export class CommentSearchComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly activatedRoute = inject(ActivatedRoute);
   private readonly router = inject(Router);
   private readonly cdr = inject(ChangeDetectorRef);
   private readonly store = inject(Store);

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

   // #region Constructors (1)

   constructor() {
      inject(DestroyRef).onDestroy(() => this.cancelSearch());

      merge(this.activatedRoute.queryParamMap.pipe(map((params) => params.get('s'))), this.searchTriggered$)
         .pipe(
            filter((x): x is string => !!x),
            untilDestroyed(this),
         )
         .subscribe((base64searchContext) => {
            this.searchContext = CommentSearchContext.fromBase64(base64searchContext);
            this.searchContext.l = this.store.selectSnapshot(CommentSearchState.getLimit);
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
}
