import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {BsModalService} from "ngx-bootstrap";
import {merge, Subscription} from 'rxjs';
import {debounceTime, map} from 'rxjs/operators';
import {ObservableComponent} from '../../../components-base';
import {ISearchCriteria, IUser} from '../../../interfaces';
import {createMonitor, monitor} from '../../../rx-extensions';
import {BackendService, LocalPersistenceService} from '../../../services';
import {CommentResultDialogComponent} from "../../comment-result-dialog/comment-result-dialog.component";
import {SearchComponent} from '../search/search.component';
import {maybe} from "../../../maybe";

@Component({
  selector: 'regor-user-search-results',
  templateUrl: './user-search-results.component.html',
  styleUrls: ['./user-search-results.component.scss']
})
export class UserSearchResultsComponent extends ObservableComponent implements OnInit, OnDestroy {

  public streamMonitor = createMonitor();
  public searchString = '';
  public results: IUser[] | null;
  public lastCheckedUserIds: string[];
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
    this.lastCheckedUserIds = [];
    maybe(this.searchSubscription).do(x => x.unsubscribe());
    this.searchSubscription = this.backendService.searchUser(this.searchString)
      .pipe(monitor(this.streamMonitor))
      .subscribe(x => {
        this.results = x;
        this.lastCheckedUserIds = this.localPersistenceService.lastCheckedUserIds;
      }, () => {
        this.lastCheckedUserIds = this.localPersistenceService.lastCheckedUserIds;
      });
  }

  public ngOnInit() {
    const routeSubscription = merge(
      SearchComponent.searchRequested,
      this.activatedRoute.params
    ).subscribe((searchCriteria: ISearchCriteria) => {
      if (searchCriteria.searchString) {
        this.querySearch(searchCriteria.searchString.replace(/(\r\n\t|\n|\r\t)/gm, ''));
      } else {
        this.lastCheckedUserIds = this.localPersistenceService.lastCheckedUserIds;
      }
    });
    this.addSubscription(routeSubscription);
  }

  public onHeatmapEntryClick(value: any) {
    const modalRef = this.bsModalService.show(CommentResultDialogComponent,
      {class: 'modal-lg  full-dialog'}).content as CommentResultDialogComponent;
    modalRef.displayComments(value.userId, value.time, value.forumId);
  }
}
