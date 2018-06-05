import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {merge, Subscription} from 'rxjs';
import {debounceTime, map} from 'rxjs/operators';
import {ISavedComment} from '../../../interfaces';
import {BackendService} from '../../../services/backend.service';
import {LocalPersistenceService} from '../../../services/local-persistence.service';
import {SearchComponent} from '../search/search.component';

@Component({
  selector: 'regor-comment-search-results',
  templateUrl: './comment-search-results.component.html',
  styleUrls: ['./comment-search-results.component.scss']
})
export class CommentSearchResultsComponent implements OnInit, OnDestroy {
  public isBusy = false;
  public searchString = '';
  private searchRequestedSubscription: Subscription | null;
  private routeChangesSubscription: Subscription | null;
  public results: ISavedComment[] | null;
  public whereToSearch: string;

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
    public localPersistenceService: LocalPersistenceService
  ) {
  }

  private querySearch(searchString: string) {
    this.searchString = searchString;
    this.isBusy = true;
    this.backendService.searchComments(this.whereToSearch, this.searchString).subscribe(results => {
      this.results = results;
      this.isBusy = false;
    });
  }

  public ngOnInit() {
    this.routeChangesSubscription = this.activatedRoute.params.subscribe(_ => {
      this.whereToSearch = this.activatedRoute.snapshot.routeConfig.path;
    });
    merge(SearchComponent.searchRequested, this.activatedRoute.params.pipe(map(x => x['search'])))
      .pipe(debounceTime(100))
      .subscribe(searchString => {
        if (searchString == null) {
          this.results = null;
        } else {
          this.querySearch(searchString);
        }
      });
  }

  public ngOnDestroy(): void {
    if (this.searchRequestedSubscription) {
      this.searchRequestedSubscription.unsubscribe();
    }
    if (this.routeChangesSubscription) {
      this.routeChangesSubscription.unsubscribe();
    }
  }

}
