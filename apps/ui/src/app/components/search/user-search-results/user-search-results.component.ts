import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {merge} from 'rxjs';
import {debounceTime, map} from 'rxjs/operators';
import {ObservableComponent} from '../../../components-base';
import {ICachedResult, IUserSearch} from '../../../interfaces';
import {createMonitor, monitor} from '../../../rx-extensions';
import {BackendService, LocalPersistenceService} from '../../../services';
import {SearchComponent} from '../search/search.component';

@Component({
  selector: 'regor-user-search-results',
  templateUrl: './user-search-results.component.html',
  styleUrls: ['./user-search-results.component.scss']
})
export class UserSearchResultsComponent extends ObservableComponent implements OnInit, OnDestroy {

  public streamMonitor = createMonitor();
  public searchString = '';
  public results: ICachedResult<IUserSearch[]> | null;

  constructor(
    private backendService: BackendService,
    private activatedRoute: ActivatedRoute,
    public localPersistenceService: LocalPersistenceService,
    private router: Router
  ) {
    super();
  }

  private querySearch(searchString: string) {
    this.searchString = searchString;
    this.results = null;
    this.backendService.searchUser(this.searchString)
      .pipe(monitor(this.streamMonitor))
      .subscribe(x => {
      this.results = x;
    });
  }

  public openUser(user: IUserSearch) {
    this.localPersistenceService.addNewLastCheckedUser(user);
    this.router.navigate(['user-file', user.userId]);
  }

  public ngOnInit() {
    this.addSubscription(merge(SearchComponent.searchRequested, this.activatedRoute.params.pipe(map(x => x['search'])))
      .pipe(debounceTime(100))
      .subscribe(searchString => {
        if (searchString == null) {
          this.results = null;
        } else {
          this.querySearch(searchString.replace(/(\r\n\t|\n|\r\t)/gm, ''));
        }
      }));
  }
}
