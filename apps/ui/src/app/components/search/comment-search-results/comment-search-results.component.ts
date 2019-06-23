import { Component, OnInit } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { IComment, ISearchCriteria } from "@app/interfaces";
import { CommentsDataSource } from "@app/types";
import { ObservableComponent } from "@components-base/observable.component";
import { maybe } from "@maybe/maybe";
import { createMonitor, monitor } from "@rx/stream-monitor";
import { BackendService } from "@services/backend.service";
import { LocalPersistenceService } from "@services/local-persistence.service";
import { merge, Subscription } from "rxjs";
import { filter } from "rxjs/operators";
import { SearchComponent } from "../search/search.component";

@Component({
  selector: "regor-comment-search-results",
  templateUrl: "./comment-search-results.component.html",
  styleUrls: ["./comment-search-results.component.scss"]
})
export class CommentSearchResultsComponent extends ObservableComponent
  implements OnInit {
  public streamMonitor = createMonitor();
  public searchCriteria: ISearchCriteria = { searchString: "" };
  public results: IComment[] | null;
  public whereToSearch: string;
  public commentsSearchSubscription: Subscription | null;

  public get keyword() {
    if (!this.searchCriteria.searchString) {
      return this.searchCriteria.searchString;
    }
    const parts = this.searchCriteria.searchString.split(":");
    if (parts.length !== 2) {
      return this.searchCriteria.searchString;
    } else {
      if (!parts[0] || !parts[1]) {
        return this.searchCriteria.searchString;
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

  private querySearch(searchCriteria: ISearchCriteria) {
    this.searchCriteria = searchCriteria;
    maybe(this.commentsSearchSubscription).do((x) => x.unsubscribe());
    this.results = [];
    this.commentsSearchSubscription = this.backendService
      .searchCommentsEventStream(
        this.whereToSearch as CommentsDataSource,
        this.searchCriteria.searchString,
        searchCriteria.from ? new Date(Number(searchCriteria.from)) : null,
        searchCriteria.to ? new Date(Number(searchCriteria.to)) : null
      )
      .pipe(monitor(this.streamMonitor))
      .subscribe(
        (result) => {
          this.results.push(result);
        },
      );
  }

  public searchForKeyword(searchString: string) {
    this.localPersistenceService.addKeyword(searchString);
    this.router.navigate(["search", this.whereToSearch, { searchString }]);
  }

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
}
