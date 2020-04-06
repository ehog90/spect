import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ISearchCriteria, IUserNameWithId } from '@app/interfaces';
import { ObservableComponent } from '@components-base/observable.component';
import { CommentResultDialogComponent } from '@components/comment-result-dialog/comment-result-dialog.component';
import { maybe } from '@maybe/maybe';
import { indexedDbPreload } from '@rx/indexed-db-preload';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { UserDataService } from '@services/data/user-data.service';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { SearchQueryService } from '@services/search-query.service';
import { BsModalService } from 'ngx-bootstrap/modal';
import { Subscription } from 'rxjs';

@Component({
   selector: 'regor-user-search-results',
   templateUrl: './user-search-results.component.html',
   styleUrls: ['./user-search-results.component.scss']
})
export class UserSearchResultsComponent extends ObservableComponent implements OnInit, OnDestroy {
   // #region Properties (5)

   public lastCheckedUsers: IUserNameWithId[];
   public results: IUserNameWithId[] | null;
   public searchString = '';
   public searchSubscription: Subscription | null;
   public streamMonitor = createMonitor();

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor(
      private userDataService: UserDataService,
      private activatedRoute: ActivatedRoute,
      private bsModalService: BsModalService,
      public localPersistenceService: LocalPersistenceService,
      private searchQueryService: SearchQueryService
   ) {
      super();
   }
   // #endregion Constructors (1)

   // #region Public Methods (2)

   public ngOnInit() {
      const routeSubscription = this.searchQueryService.lastQuery.subscribe(
         (searchCriteria: ISearchCriteria) => {
            if (searchCriteria.searchString) {
               this.querySearch(searchCriteria.searchString.replace(/(\r\n\t|\n|\r\t)/gm, ''));
            } else {
               this.lastCheckedUsers = this.localPersistenceService.lastCheckedUsers;
            }
         }
      );
      this.addSubscription(routeSubscription);
   }

   public onHeatmapEntryClick(value: any) {
      const modalRef = this.bsModalService.show(CommentResultDialogComponent, {
         class: 'modal-lg  full-dialog'
      }).content as CommentResultDialogComponent;
      modalRef.displayComments(value.userId, value.time, value.forumId);
   }

   // #endregion Public Methods (2)

   // #region Private Methods (1)

   private querySearch(searchString: string) {
      this.searchString = searchString;
      this.results = null;
      maybe(this.searchSubscription).do(x => x.unsubscribe());
      this.searchSubscription = this.userDataService
         .searchUserFromCache(this.searchString)
         .pipe(
            monitor(this.streamMonitor),
            indexedDbPreload('user-search', searchString, 60)
         )
         .subscribe(
            results => {
               if (results == null) {
                  return;
               }
               this.results = results.map(
                  x =>
                     ({
                        userId: x.userId,
                        userName: x.lastKnownNames.userName,
                        displayName: x.lastKnownNames.displayName
                     } as any)
               );
               this.lastCheckedUsers = this.localPersistenceService.lastCheckedUsers;
            },
            () => {
               this.lastCheckedUsers = this.localPersistenceService.lastCheckedUsers;
            }
         );
   }

   // #endregion Private Methods (1)
}
