import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CommentSearchContext } from '@app/entities/comment-search-context';
import { IComment } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { CommentDataService } from '@services/data/comment-data.service';
import { Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { filter, map } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-comment-search',
   templateUrl: './comment-search.component.html',
   styleUrls: ['./comment-search.component.scss'],
})
export class CommentSearchComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (5)

   public commentSearchSubscription: Subscription | null = null;
   public limit = 100;
   public results: IComment[] | null = null;
   public searchContext = CommentSearchContext.create();
   public streamMonitor = createMonitor();

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor(private commentDataService: CommentDataService, private activatedRoute: ActivatedRoute) {
      super();
      this.activatedRoute.queryParamMap
         .pipe(
            map((x) => x.get('s')),
            filter((x) => !!x),
            this.addAsDisposable()
         )
         .subscribe((text) => {
            this.searchContext.texts = [text];
            this.search();
         });
   }

   // #endregion Constructors (1)

   // #region Public Methods (5)

   public ngOnInit() {}

   public search() {
      this.results = [];
      this.commentSearchSubscription?.unsubscribe();
      this.commentSearchSubscription = this.commentDataService
         .searchCommentsV2EventStream(this.searchContext, this.limit)
         .pipe(monitor(this.streamMonitor), this.addAsDisposable())
         .subscribe((result) => this.results?.push(result));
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
