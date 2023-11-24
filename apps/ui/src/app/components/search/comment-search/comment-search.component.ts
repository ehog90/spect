import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { CommentSearchContext } from '@app/entities/comment-search-context';
import { IComment } from '@app/interfaces';
import { countLines } from '@app/utils/text';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { CommentDataService } from '@services/data/comment-data.service';
import { merge, Subject, Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { filter, map } from 'rxjs/operators';

@UntilDestroy()
@Component({
   selector: 'regor-comment-search',
   templateUrl: './comment-search.component.html',
   styleUrls: ['./comment-search.component.scss'],
})
export class CommentSearchComponent implements OnInit {
   // #region Properties (6)

   public commentSearchSubscription: Subscription | null = null;
   public countLines = countLines;
   public results: IComment[] | null = null;
   public searchContext = CommentSearchContext.create();
   public searchTriggered$ = new Subject<ParamMap>();
   public streamMonitor = createMonitor();

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor(
      private readonly commentDataService: CommentDataService,
      private readonly activatedRoute: ActivatedRoute,
      private readonly router: Router,
   ) {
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

   // #region Public Methods (6)

   public insertEsz() {
      this.searchContext.insertText('É\nS\nZ');
   }

   public ngOnInit() {}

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

   // #endregion Public Methods (6)
}
