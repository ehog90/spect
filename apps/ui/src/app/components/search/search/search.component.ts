import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ISearchCriteria } from '@app/interfaces';
import { ObservableComponent } from '@components-base/observable.component';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';

type SearchTypes = 'TTL' | 'PERMANENT' | 'user-files';

@Component({
  selector: 'regor-search',
  templateUrl: './search.component.html',
  styleUrls: ['./search.component.scss']
})
export class SearchComponent extends ObservableComponent implements OnInit {

  // #endregion Properties (6)

  // #region Constructors (1)

  constructor(
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private localPersistenceService: LocalPersistenceService
  ) {
    super();
  }

  public static searchRequested = new Subject<ISearchCriteria | null>();
  // #region Properties (6)

  private earliestDate = new Date();
  private lastDate = new Date();

  public searchString = '';
  public userSearchSubject = new Subject<String>();
  public whereToSearch: SearchTypes;

  // #endregion Constructors (1)

  // #region Public Methods (5)

  public clear() {
    this.searchString = '';
    this.search();
    SearchComponent.searchRequested.next(null);
  }

  public ngOnInit() {
    this.earliestDate.setDate(this.earliestDate.getDate() - 7);

    const userSearchSubjectSubscription = this.userSearchSubject
      .pipe(debounceTime(500))
      .subscribe((x) => {
        this.search();
      });

    const activatedRouteSubscription = this.activatedRoute.url.subscribe(
      (_) => {
        const childRoute = this.activatedRoute.snapshot.children[0];
        const childRouteParams = childRoute.params as ISearchCriteria;
        this.whereToSearch = childRoute.routeConfig.path as SearchTypes;
        this.searchString = childRouteParams.searchString;
        console.log(childRouteParams);
        if (
          childRouteParams.from &&
          childRouteParams.to &&
          !childRouteParams.disableRange
        ) {
        } else {
          const newRouteParams = { ...childRouteParams };
          this.router.navigate(['search', this.whereToSearch, newRouteParams]);
        }
      }
    );
    this.addSubscription(
      activatedRouteSubscription,
      userSearchSubjectSubscription
    );
  }

  public onKeyDown(event) {
    if (event.key === 'Enter') {
      this.search();
    }
  }

  public search() {
    if (!this.searchString) {
      return;
    }
    if (this.whereToSearch !== 'user-files') {
      this.localPersistenceService.addKeyword(this.searchString);
    }

    const searchCriteria: ISearchCriteria = {
      searchString: this.searchString
    };
    searchCriteria.disableRange = true;
    SearchComponent.searchRequested.next(searchCriteria);
    this.router.navigate(['search', this.whereToSearch, searchCriteria]);
  }

  public switchSource(source: string) {
    if (this.searchString) {
      this.router.navigate([
        'search',
        source,
        { searchString: this.searchString }
      ]);
    } else {
      this.router.navigate(['search', source]);
    }
  }

  // #endregion Public Methods (5)
}
