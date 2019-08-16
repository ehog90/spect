import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IComment, ISearchCriteria } from '@app/interfaces';
import { CommentsDataSource } from '@app/types';
import { ObservableComponent } from '@components-base/observable.component';
import { maybe } from '@maybe/maybe';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { CommentDataService } from '@services/data/comment-data.service';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { merge, Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';

import { SearchComponent } from '../search/search.component';

@Component({
  selector: 'regor-comment-search-results',
  templateUrl: './comment-search-results.component.html',
  styleUrls: ['./comment-search-results.component.scss']
})
export class CommentSearchResultsComponent extends ObservableComponent
  implements OnInit {
  // #region Properties (5)

  public commentsSearchSubscription: Subscription | null;
  public results: IComment[] | null;
  public searchCriteria: ISearchCriteria = { searchString: '' };
  public streamMonitor = createMonitor();
  public whereToSearch: string;

  // #endregion Properties (5)

  // #region Constructors (1)

  constructor(
    private commentDataService: CommentDataService,
    private activatedRoute: ActivatedRoute,
    private router: Router,
    public localPersistenceService: LocalPersistenceService
  ) {
    super();
  }

  // #endregion Constructors (1)

  // #region Public Accessors (1)

  public get keyword() {
    if (!this.searchCriteria.searchString) {
      return this.searchCriteria.searchString;
    }
    const parts = this.searchCriteria.searchString.split(':');
    if (parts.length !== 2) {
      return this.searchCriteria.searchString;
    } else {
      if (!parts[0] || !parts[1]) {
        return this.searchCriteria.searchString;
      }
      return parts[1];
    }
  }

  // #endregion Public Accessors (1)

  // #region Public Methods (2)

  public ngOnInit() {
    const paramsSubscription = this.activatedRoute.params.subscribe(() => {
      this.whereToSearch = this.activatedRoute.snapshot.routeConfig.path;
    });
    const routeSubscription = merge(
      SearchComponent.searchRequested,
      this.activatedRoute.params
    )
      .pipe(filter((x) => !!x && x.searchString))
      .subscribe((searchCriteria) => {
        this.querySearch(searchCriteria as ISearchCriteria);
      });
    this.addSubscription(routeSubscription, paramsSubscription);
  }

  public searchForKeyword(searchString: string) {
    this.localPersistenceService.addKeyword(searchString);
    this.router.navigate(['search', this.whereToSearch, { searchString }]);
  }

  // #endregion Public Methods (2)

  // #region Private Methods (1)

  private querySearch(searchCriteria: ISearchCriteria) {
    this.searchCriteria = searchCriteria;
    maybe(this.commentsSearchSubscription).do((x) => x.unsubscribe());
    this.results = [];
    this.commentsSearchSubscription = this.commentDataService
      .searchCommentsEventStream(
        this.whereToSearch as CommentsDataSource,
        this.searchCriteria.searchString,
        searchCriteria.from ? new Date(Number(searchCriteria.from)) : null,
        searchCriteria.to ? new Date(Number(searchCriteria.to)) : null
      )
      .pipe(monitor(this.streamMonitor))
      .subscribe((result) => {
        this.results.push(result);
      });
  }

  // #endregion Private Methods (1)
}
