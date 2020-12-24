import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IUser, IUserNameWithId } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { UserDataService } from '@services/data/user-data.service';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { from, toArray } from 'ix/iterable';
import { distinct } from 'ix/iterable/operators';
import { Subscription } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-user-search',
   templateUrl: './user-search.component.html',
   styleUrls: ['./user-search.component.scss'],
})
export class UserSearchComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (6)

   public lastCheckedUsers: IUserNameWithId[];
   public results: IUserNameWithId[] | null;
   public searchString = '';
   public searchSubscription: Subscription | null;
   public selectedUsers: IUser[] = [];
   public streamMonitor = createMonitor();

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor(
      private activatedRoute: ActivatedRoute,
      private userDataService: UserDataService,
      private router: Router,
      private localPersistenceService: LocalPersistenceService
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
   }

   public ngOnInit() {
      this.lastCheckedUsers = this.localPersistenceService.lastCheckedUsers;
      this.activatedRoute.queryParamMap
         .pipe(
            map((x) => x.get('s')),
            filter((x) => !!x),
            this.addAsDisposable()
         )
         .subscribe((text) => {
            this.searchString = text;
            this.search();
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
      this.results = null;
      this.searchSubscription?.unsubscribe();
      this.searchSubscription = this.userDataService
         .searchUserCache(this.searchString, 10)
         .pipe(monitor(this.streamMonitor))
         .subscribe(
            (results) => {
               if (results == null) {
                  return;
               }
               this.results = results.map(
                  (x) =>
                     ({
                        userId: x.userId,
                        userName: x.lastKnownNames.userName,
                        displayName: x.lastKnownNames.displayName,
                     } as any)
               );
               this.lastCheckedUsers = this.localPersistenceService.lastCheckedUsers;
            },
            () => {
               this.lastCheckedUsers = this.localPersistenceService.lastCheckedUsers;
            }
         );
   }

   public switchSource(source: string) {
      this.router.navigate(['search', source]);
   }

   public userSelected(user: IUser) {
      this.selectedUsers = from([...this.selectedUsers, user])
         .pipe(distinct({ keySelector: (x) => x.userId }))
         .pipe(toArray);
   }

   // #endregion Public Methods (7)
}
