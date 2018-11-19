import {Component, OnDestroy, OnInit} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {BsModalService} from "ngx-bootstrap";
import {merge} from 'rxjs';
import {debounceTime, map} from 'rxjs/operators';
import {ObservableComponent} from '../../../components-base';
import {IUser} from '../../../interfaces';
import {createMonitor, monitor} from '../../../rx-extensions';
import {BackendService, LocalPersistenceService} from '../../../services';
import {CommentResultDialogComponent} from "../../comment-result-dialog/comment-result-dialog.component";
import {SearchComponent} from '../search/search.component';

@Component({
  selector: 'regor-user-search-results',
  templateUrl: './user-search-results.component.html',
  styleUrls: ['./user-search-results.component.scss']
})
export class UserSearchResultsComponent extends ObservableComponent implements OnInit, OnDestroy {

  public streamMonitor = createMonitor();
  public searchString = '';
  public results: IUser[] | null;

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
    this.backendService.searchUser(this.searchString)
      .pipe(monitor(this.streamMonitor))
      .subscribe(x => {
        this.results = x;
      });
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

  public onHeatmapEntryClick(value: any) {
    const modalRef = this.bsModalService.show(CommentResultDialogComponent,
      {class: 'modal-lg  full-dialog'}).content as CommentResultDialogComponent;
    modalRef.displayComments(value.userId, value.time, value.forumId);
  }
}
