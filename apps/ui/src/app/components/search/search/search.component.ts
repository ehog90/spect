import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ISearchCriteria, IUser } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { SearchTypes } from '@app/types';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { SearchQueryService } from '@services/search-query.service';
import { from, toArray } from 'ix/iterable';
import { distinct } from 'ix/iterable/operators';
import { shareReplay, take } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-search',
   templateUrl: './search.component.html',
   styleUrls: ['./search.component.scss'],
})
export class SearchComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (5)

   private earliestDate = new Date();
   private lastDate = new Date();

   public searchString = '';
   public selectedUsers: IUser[] = [];
   public whereToSearch: SearchTypes;

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor(
      private activatedRoute: ActivatedRoute,
      private router: Router,
      private localPersistenceService: LocalPersistenceService,
      private searchQueryService: SearchQueryService
   ) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Accessors (2)

   public get filteredToUsers() {
      return this.selectedUsers.length !== 0;
   }

   public get selectedUserIds() {
      return this.selectedUsers.map((u) => u.userId);
   }

   // #endregion Public Accessors (2)

   // #region Public Methods (7)

   public clear() {
      this.searchString = '';
      this.selectedUsers = [];
      this.search();
      this.searchQueryService.lastQuery.next(null);
   }

   public ngOnInit() {
      this.earliestDate.setDate(this.earliestDate.getDate() - 7);
      this.activatedRoute.url.pipe(this.addAsDisposable()).subscribe((_) => {
         const childRoute = this.activatedRoute.snapshot.children[0];
         this.whereToSearch = childRoute?.routeConfig?.path as SearchTypes;
      });
      this.searchQueryService.lastQuery.pipe(this.addAsDisposable()).subscribe((v) => {
         if (v) {
            this.searchString = v.searchString;
         }
      });
   }

   public onKeyDown(event) {
      if (event.key === 'Enter') {
         this.search();
      }
   }

   public removeUser(user: IUser) {
      this.selectedUsers = this.selectedUsers.filter((u) => u.userId !== user.userId);
   }

   public search() {
      if (this.whereToSearch !== 'user-files') {
         this.localPersistenceService.addKeyword(this.searchString);
      }
      const searchCriteria: ISearchCriteria = {
         searchString: this.searchString,
         users: this.selectedUserIds,
         disableRange: true,
         whereToSearch: this.whereToSearch,
      };
      this.searchQueryService.lastQuery.next(searchCriteria);
      this.router.navigate(['search', this.whereToSearch]);
   }

   public switchSource(source: string) {
      this.searchQueryService.lastQuery.pipe(shareReplay(), take(1)).subscribe((v) => {
         if (v) {
            this.searchString = v.searchString;
            this.whereToSearch = v.whereToSearch;
            this.searchQueryService.lastQuery.next(v);
         }
      });
      this.router.navigate(['search', source]);
   }

   public userSelected(user: IUser) {
      this.selectedUsers = from([...this.selectedUsers, user])
         .pipe(distinct((u) => u.userId))
         .pipe(toArray);
   }

   // #endregion Public Methods (7)
}
