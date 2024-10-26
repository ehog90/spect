import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { CommentSearchContext } from '@app/entities/comment-search-context';
import { IComment } from '@app/interfaces';
import { countLines } from '@app/utils/text';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { CommentDataService } from '@services/data/comment-data.service';
import { merge, Subject, Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { filter, map } from 'rxjs/operators';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { FormsModule } from '@angular/forms';
import { ForumSearchTypeaheadComponent } from '../forum-search-typeahead/forum-search-typeahead.component';
import { ForumBadgeComponent } from '../../forum-badge/forum-badge.component';
import { UserSearchTypeaheadComponent } from '../user-search-typeahead/user-search-typeahead.component';
import { UserBadgeComponent } from '../../user-badge/user-badge.component';
import { RangeSelectorComponent } from '../../range-selector/range-selector.component';
import { CommentComponent } from '../../comment/comment.component';
import { LoadingDecoratorComponent } from '../../loading-decorator/loading-decorator.component';

@UntilDestroy()
@Component({
   selector: 'regor-comment-search',
   templateUrl: './comment-search.component.html',
   styleUrls: ['./comment-search.component.scss'],
   standalone: true,
   imports: [
      FaIconComponent,
      FormsModule,
      ForumSearchTypeaheadComponent,
      ForumBadgeComponent,
      UserSearchTypeaheadComponent,
      UserBadgeComponent,
      RangeSelectorComponent,
      CommentComponent,
      LoadingDecoratorComponent,
   ],
})
export class CommentSearchComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly activatedRoute = inject(ActivatedRoute);
   private readonly router = inject(Router);

   // #region Properties (6)

   public commentSearchSubscription: Subscription | null = null;
   public countLines = countLines;
   public results: IComment[] | null = null;
   public searchContext = CommentSearchContext.create();
   public searchTriggered$ = new Subject<ParamMap>();
   public streamMonitor = createMonitor();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor() {
      merge(this.activatedRoute.queryParamMap, this.searchTriggered$)
         .pipe(
            map((x) => x.get('s')),
            filter((x) => !!x),
            untilDestroyed(this),
         )
         .subscribe((base64searchContext) => {
            this.searchContext = CommentSearchContext.fromBase64(base64searchContext);
            this.results = [];
            this.commentSearchSubscription?.unsubscribe();
            this.commentSearchSubscription = this.commentDataService
               .searchCommentsV2EventStream(this.searchContext)
               .pipe(monitor(this.streamMonitor), untilDestroyed(this))
               .subscribe((result) => this.results?.push(result));
         });
   }

   // #endregion Constructors (1)

   // #region Public Methods (5)

   public insertEsz() {
      this.searchContext.insertText('É\nS\nZ');
   }

   public search() {
      this.router.navigate(['./comment-search'], { queryParams: { s: this.searchContext.toBase64() } });
      this.searchTriggered$.next(this.activatedRoute.snapshot.queryParamMap);
   }

   public trackByForumId(index: number, str: string): string {
      return str;
   }

   public trackById(index: number, obj: any): any {
      return index;
   }

   public trackByUserId(index: number, str: string): string {
      return str;
   }

   // #endregion Public Methods (5)
}
