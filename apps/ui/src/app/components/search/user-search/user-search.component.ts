import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IUser, IUserNameWithId } from '@app/interfaces';
import { AddUser } from '@app/store/user/user.actions';
import { UserState } from '@app/store/user/user.state';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { Select, Store } from '@ngxs/store';
import { UserDataService } from '@services/data/user-data.service';
import uniqBy from 'lodash/uniqBy';
import { Observable, Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { filter, map } from 'rxjs/operators';

@UntilDestroy()
@Component({
   selector: 'regor-user-search',
   templateUrl: './user-search.component.html',
   styleUrls: ['./user-search.component.scss'],
})
export class UserSearchComponent implements OnInit {
   // #region Properties (6)

   public results: IUserNameWithId[] | null;
   public searchString = '';
   public searchSubscription: Subscription | null;
   public selectedUsers: IUser[] = [];
   public streamMonitor = createMonitor();

   @Select(UserState.getUsers)
   public lastCheckedUsers$: Observable<IUserNameWithId[]>;

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor(
      private readonly activatedRoute: ActivatedRoute,
      private readonly userDataService: UserDataService,
      private readonly router: Router,
   ) {}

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
      this.activatedRoute.queryParamMap
         .pipe(
            map((x) => x.get('s')),
            filter((x) => !!x),
            untilDestroyed(this),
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
         .subscribe((results) => {
            if (results == null) {
               return;
            }
            this.results = results.map(
               (x) =>
                  ({
                     userId: x.userId,
                     userName: x.lastKnownNames.userName,
                     displayName: x.lastKnownNames.displayName,
                  }) as any,
            );
         });
   }

   public switchSource(source: string) {
      this.router.navigate(['search', source]);
   }

   // #endregion Public Methods (7)
}
