import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {merge, Subscription} from 'rxjs';
import {filter, map} from 'rxjs/operators';
import {ObservableComponent} from '../../../components-base';
import {IComment} from '../../../interfaces';
import {createMonitor, monitor} from '../../../rx-extensions';
import {BackendService, LocalPersistenceService} from '../../../services';
import {CommentsDataSource} from "../../../types";
import {SearchComponent} from '../search/search.component';
import {maybe} from "../../../maybe";

@Component({
  selector: 'regor-comment-search-results',
  templateUrl: './comment-search-results.component.html',
  styleUrls: ['./comment-search-results.component.scss']
})
export class CommentSearchResultsComponent extends ObservableComponent implements OnInit {
  public streamMonitor = createMonitor();
  public searchString = '';
  public results: IComment[] | null;
  public whereToSearch: string;
  public commentsSearchSubscription: Subscription | null;

  public get keyword() {
    if (!this.searchString) {
      return this.searchString;
    }
    const parts = this.searchString.split(':');
    if (parts.length !== 2) {
      return this.searchString;
    } else {
      if (!parts[0] || !parts[1]) {
        return this.searchString;
      }
      return parts[1];
    }
  }

  constructor(
    private backendService: BackendService,
    private activatedRoute: ActivatedRoute,
    private router: Router,
    public localPersistenceService: LocalPersistenceService
  ) {
    super();
  }

  private querySearch(searchString: string) {
    this.searchString = searchString;
    maybe(this.commentsSearchSubscription).do(x => x.unsubscribe());
    this.commentsSearchSubscription = this.backendService.searchComments(this.whereToSearch as CommentsDataSource, this.searchString)
      .pipe(monitor(this.streamMonitor))
      .subscribe(results => {
        this.results = results;
      });
  }

  public searchForKeyword(tagName: string) {
    this.localPersistenceService.addKeyword(tagName);
    this.router.navigate(['search', this.whereToSearch, {search: tagName}]);
  }

  public ngOnInit() {
    const paramsSubscription = this.activatedRoute.params.subscribe(() => {
      this.whereToSearch = this.activatedRoute.snapshot.routeConfig.path;
    });
    const routeSubscription = merge(SearchComponent.searchRequested, this.activatedRoute.params).pipe(
      map(x => x['search']),
      filter(x => !!x))
      .subscribe(searchString => {
        this.querySearch(searchString);
      });
    this.addSubscription(routeSubscription, paramsSubscription);
  }
}
