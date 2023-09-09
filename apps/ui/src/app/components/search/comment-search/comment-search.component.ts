import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { CommentSearchContext } from '@app/entities/comment-search-context';
import { IComment } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { countLines } from '@app/utils/text';
import { CommentDataService } from '@services/data/comment-data.service';
import { merge, Subject, Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { filter, map } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-comment-search',
   templateUrl: './comment-search.component.html',
   styleUrls: ['./comment-search.component.scss'],
})
export class CommentSearchComponent extends Mixin(WithDispose) implements OnInit {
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
      super();
      merge(this.activatedRoute.queryParamMap, this.searchTriggered$)
         .pipe(
            map((x) => x.get('s')),
            filter((x) => !!x),
            this.addAsDisposable(),
         )
         .subscribe((base64searchContext) => {
            this.searchContext = CommentSearchContext.fromBase64(base64searchContext);
            this.results = [];
            this.commentSearchSubscription?.unsubscribe();
            this.commentSearchSubscription = this.commentDataService
               .searchCommentsV2EventStream(this.searchContext)
               .pipe(monitor(this.streamMonitor), this.addAsDisposable())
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
