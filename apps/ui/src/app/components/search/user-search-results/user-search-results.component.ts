import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {merge, Subscription} from 'rxjs';
import {debounceTime, map} from 'rxjs/operators';
import {ICachedResult, IUserSearch} from '../../../interfaces';
import {BackendService} from '../../../services/backend.service';
import {LocalPersistenceService} from '../../../services/local-persistence.service';
import {SearchComponent} from '../search/search.component';

@Component({
  selector: 'regor-user-search-results',
  templateUrl: './user-search-results.component.html',
  styleUrls: ['./user-search-results.component.scss']
})
export class UserSearchResultsComponent implements OnInit, OnDestroy {

  public isBusy = false;
  public searchString = '';
  public results: ICachedResult<IUserSearch[]> | null;
  private searchRequestedSubscription: Subscription | null;

  constructor(
    private backendService: BackendService,
    private activatedRoute: ActivatedRoute,
    public localPersistenceService: LocalPersistenceService,
    private router: Router
  ) {
  }

  private querySearch(searchString: string) {
    this.searchString = searchString;
    this.isBusy = true;
    this.results = null;
    this.backendService.searchUser(this.searchString).subscribe(x => {
      this.results = x;
      this.isBusy = false;
    });
  }

  public openUser(user: IUserSearch) {
    this.localPersistenceService.addNewLastCheckedUser(user);
    this.router.navigate(['user-file', user.userId]);
  }

  public ngOnInit() {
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
  }

}
