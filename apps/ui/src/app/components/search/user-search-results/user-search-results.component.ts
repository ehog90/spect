import { Component, OnDestroy, OnInit } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { BsModalService } from "ngx-bootstrap";
import { merge, Subscription } from "rxjs";
import { ObservableComponent } from "../../../components-base";
import { ISearchCriteria, IUser } from "../../../interfaces";
import { maybe } from "../../../maybe";
import { createMonitor, indexedDbPreload, monitor } from "../../../rx-extensions";
import { BackendService, LocalPersistenceService } from "../../../services";
import { CommentResultDialogComponent } from "../../comment-result-dialog/comment-result-dialog.component";
import { SearchComponent } from "../search/search.component";
import { IUserNameWithId } from "./../../../interfaces";

@Component({
  selector: "regor-user-search-results",
  templateUrl: "./user-search-results.component.html",
  styleUrls: ["./user-search-results.component.scss"]
})
export class UserSearchResultsComponent extends ObservableComponent
  implements OnInit, OnDestroy {
  public streamMonitor = createMonitor();
  public searchString = "";
  public results: IUserNameWithId[] | null;
  public lastCheckedUsers: IUserNameWithId[];
  public searchSubscription: Subscription | null;

  constructor(
    private backendService: BackendService,
    private activatedRoute: ActivatedRoute,
    private bsModalService: BsModalService,
    public localPersistenceService: LocalPersistenceService
  ) {
    super();
  }

  private querySearch(searchString: string) {
    this.searchString = searchString;
    this.results = null;
    maybe(this.searchSubscription).do((x) => x.unsubscribe());
    this.searchSubscription = this.backendService
      .searchUserFromCache(this.searchString)
      .pipe(
        monitor(this.streamMonitor),
        indexedDbPreload("user-search", searchString, 60)
      )
      .subscribe(
        (results) => {
          this.results = results.map(
            (x) =>
              <IUserNameWithId>{
                userId: x.userId,
                userName: x.lastKnownNames.userName,
                displayName: x.lastKnownNames.displayName
              }
          );
          this.lastCheckedUsers = this.localPersistenceService.lastCheckedUsers;
        },
        () => {
          this.lastCheckedUsers = this.localPersistenceService.lastCheckedUsers;
        }
      );
  }

  public ngOnInit() {
    const routeSubscription = merge(
      SearchComponent.searchRequested,
      this.activatedRoute.params
    ).subscribe((searchCriteria: ISearchCriteria) => {
      if (searchCriteria.searchString) {
        this.querySearch(
          searchCriteria.searchString.replace(/(\r\n\t|\n|\r\t)/gm, "")
        );
      } else {
        this.lastCheckedUsers = this.localPersistenceService.lastCheckedUsers;
      }
    });
    this.addSubscription(routeSubscription);
  }

  public onHeatmapEntryClick(value: any) {
    const modalRef = this.bsModalService.show(CommentResultDialogComponent, {
      class: "modal-lg  full-dialog"
    }).content as CommentResultDialogComponent;
    modalRef.displayComments(value.userId, value.time, value.forumId);
  }
}
