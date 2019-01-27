import { Component, OnInit } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { Subject } from "rxjs";
import { debounceTime, throttle } from "rxjs/operators";
import { ISearchCriteria } from "../../../interfaces";
import { LocalPersistenceService } from "../../../services";
import { ObservableComponent } from "./../../../components-base/observable.component";

type SearchTypes = "TTL" | "SELECTIVE_PERMANENT" | "user-files";

@Component({
  selector: "regor-search",
  templateUrl: "./search.component.html",
  styleUrls: ["./search.component.scss"]
})
export class SearchComponent extends ObservableComponent implements OnInit {
  public static searchRequested = new Subject<ISearchCriteria | null>();
  private earliestDate = new Date();
  private lastDate = new Date();
  private _dateRange: Date[];

  public userSearchSubject = new Subject<String>();
  public searchString = "";
  public whereToSearch: SearchTypes;
  public get dateRange() {
    return this._dateRange;
  }
  public set dateRange(value: Date[]) {
    this._dateRange = value;
    if (!value) {
      this.router.navigate([
        "search",
        this.whereToSearch,
        { disableRange: true, searchString: this.searchString }
      ]);
    }
  }

  constructor(
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private localPersistenceService: LocalPersistenceService
  ) {
    super();
  }

  public ngOnInit() {
    this.earliestDate.setDate(this.earliestDate.getDate() - 7);
    this.dateRange = [this.earliestDate, this.lastDate];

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
          this.dateRange = [
            new Date(Number(childRouteParams.from)),
            new Date(Number(childRouteParams.to))
          ];
        } else if (childRouteParams.disableRange) {
          this._dateRange = null;
        } else {
          const newRouteParams = { ...childRouteParams };
          newRouteParams.from = this.earliestDate.getTime();
          newRouteParams.to = this.lastDate.getTime();
          this.router.navigate(["search", this.whereToSearch, newRouteParams]);
        }
      }
    );
    this.addSubscription(activatedRouteSubscription, userSearchSubjectSubscription);
  }

  public onKeyDown(event) {
    if (event.key === "Enter") {
      this.search();
    }
  }

  public switchSource(source: string) {
    if (this.searchString) {
      this.router.navigate([
        "search",
        source,
        { searchString: this.searchString }
      ]);
    } else {
      this.router.navigate(["search", source]);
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
    } else {
      searchCriteria.disableRange = true;
    }
    SearchComponent.searchRequested.next(searchCriteria);
    this.router.navigate(["search", this.whereToSearch, searchCriteria]);
  }

  public clear() {
    this.searchString = "";
    this.search();
    SearchComponent.searchRequested.next(null);
  }
  public clearDate() {
    this.dateRange = null;
  }
}
