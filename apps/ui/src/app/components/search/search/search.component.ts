import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {Subject} from 'rxjs';
import {ISearchCriteria} from "../../../interfaces";
import {LocalPersistenceService} from "../../../services";

type SearchTypes = 'TTL' | 'SELECTIVE_PERMANENT' | 'user-files';

@Component({
  selector: 'regor-search',
  templateUrl: './search.component.html',
  styleUrls: ['./search.component.scss']
})
export class SearchComponent implements OnInit {
  public static searchRequested = new Subject<ISearchCriteria | null>();
  private earliestDate = new Date();
  private lastDate = new Date();
  public searchString = '';
  public whereToSearch: SearchTypes;
  public dateRange: Date[];
  constructor(
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private localPersistenceService: LocalPersistenceService
  ) {

    this.earliestDate.setDate(this.earliestDate.getDate() - 7);
    this.dateRange = [this.earliestDate, this.lastDate];

    this.activatedRoute.url.subscribe(x => {
    });
    activatedRoute.url.subscribe(_ => {
      const childRoute = activatedRoute.snapshot.children[0];
      const childRouteParams = childRoute.params as ISearchCriteria;

      this.whereToSearch = childRoute.routeConfig.path as SearchTypes;
      this.searchString = childRouteParams.searchString;
      if (childRouteParams.from && childRouteParams.to) {
        this.dateRange = [
          new Date(Number(childRouteParams.from)),
          new Date(Number(childRouteParams.to))];
      }

    });
  }

  public ngOnInit() {
  }

  public onKeyDown(event) {
    if (event.key === 'Enter') {
      this.search();
    }
  }

  public switchSource(source: string) {
    if (this.searchString) {
      this.router.navigate(['search', source, {searchString: this.searchString}]);
    } else {
      this.router.navigate(['search', source]);
    }
  }

  public search() {
    if (!this.searchString) {
      return;
    }
    if (this.whereToSearch !== "user-files") {
      this.localPersistenceService.addKeyword(this.searchString);
    }

    const searchCriteria: ISearchCriteria = {
      searchString: this.searchString
    };
    if (this.dateRange) {
      searchCriteria.from = this.dateRange[0].getTime();
      searchCriteria.to = this.dateRange[1].getTime();
    }
    SearchComponent.searchRequested.next(searchCriteria);
    this.router.navigate(['search', this.whereToSearch, searchCriteria]);
  }

  public clear() {
    this.searchString = null;
    this.router.navigate(['search', this.whereToSearch]);
    SearchComponent.searchRequested.next(null);
  }
  public clearDate() {
    this.dateRange = null;
    this.search();
  }
}
