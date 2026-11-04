import { Component, inject, signal, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { CommentSearchContext } from '@app/entities/comment-search-context';
import { Comment } from '@app/types/comment.type';
import { countLines } from '@app/utils/text';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { CommentDataService } from '@services/data/comment-data.service';
import { merge, Subject, Subscription } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { filter, map } from 'rxjs/operators';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { FormsModule } from '@angular/forms';
import { ForumBadgeComponent } from '../../forum-badge/forum-badge.component';
import { UserBadgeComponent } from '../../user-badge/user-badge.component';
import { UiUserSearchComponent } from '../../ui/search/ui-user-search.component';
import { UiForumSearchComponent } from '../../ui/search/ui-forum-search.component';
import { RangeSelectorComponent } from '../../range-selector/range-selector.component';
import { CommentComponent } from '../../comment/comment.component';
import { LoadingDecoratorComponent } from '../../loading-decorator/loading-decorator.component';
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
      LoadingDecoratorComponent,
      UiButtonComponent,
      UiSegmentedComponent,
   ],
})
export class CommentSearchComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly activatedRoute = inject(ActivatedRoute);
   private readonly router = inject(Router);
   private readonly cdr = inject(ChangeDetectorRef);

   // #region Properties (6)

   public commentSearchSubscription: Subscription | null = null;
   public countLines = countLines;
   public readonly results = signal<Comment[] | null>(null);
   public searchContext = CommentSearchContext.create();
   public searchTriggered$ = new Subject<ParamMap>();
   public streamMonitor = createMonitorSignal();
   public readonly opOptions: UiSegmentedOption[] = [
      { id: 'OR', label: 'Valamelyik', icon: ['fas', 'chevron-down'] },
      { id: 'AND', label: 'Mindegyik', icon: ['fas', 'chevron-up'] },
   ];

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor() {
      merge(this.activatedRoute.queryParamMap, this.searchTriggered$)
         .pipe(
            map((x) => x.get('s')),
            filter((x): x is string => !!x),
            untilDestroyed(this),
         )
         .subscribe((base64searchContext) => {
            this.searchContext = CommentSearchContext.fromBase64(base64searchContext);
            this.results.set([]);
            this.cdr.markForCheck();
            this.commentSearchSubscription?.unsubscribe();
            this.commentSearchSubscription = this.commentDataService
               .searchCommentsV2EventStream(this.searchContext)
               .pipe(monitorSignal(this.streamMonitor), untilDestroyed(this))
               .subscribe((result) =>
                  this.results.update((results) => (results ? [...results, result] : results)),
               );
         });
   }

   // #endregion Constructors (1)

   // #region Public Methods (5)

   public insertEsz() {
      this.searchContext.insertText('É\nS\nZ');
   }

   public setOp(op: string) {
      this.searchContext.op = op as 'OR' | 'AND';
   }

   public search() {
      this.router.navigate(['./comment-search'], { queryParams: { s: this.searchContext.toBase64() } });
      this.searchTriggered$.next(this.activatedRoute.snapshot.queryParamMap);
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
}
