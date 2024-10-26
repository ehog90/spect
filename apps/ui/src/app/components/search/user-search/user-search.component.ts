import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IUser, IUserNameWithId } from '@app/interfaces';
import { UserState } from '@app/store/user/user.state';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { Store } from '@ngxs/store';
import { UserDataService } from '@services/data/user-data.service';
import { Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { filter, map } from 'rxjs/operators';
import { ProfilePictureDirective } from '../../../directives/profile-picture.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { FormsModule } from '@angular/forms';
import { NgClass } from '@angular/common';
import { LoadingDecoratorComponent } from '../../loading-decorator/loading-decorator.component';
import { UserResultComponent } from '../../files/user-result/user-result.component';

@UntilDestroy()
@Component({
   selector: 'regor-user-search',
   templateUrl: './user-search.component.html',
   styleUrls: ['./user-search.component.scss'],
   standalone: true,
   imports: [
      ProfilePictureDirective,
      FaIconComponent,
      FormsModule,
      NgClass,
      LoadingDecoratorComponent,
      UserResultComponent,
   ],
})
export class UserSearchComponent implements OnInit {
   private readonly activatedRoute = inject(ActivatedRoute);
   private readonly userDataService = inject(UserDataService);
   private readonly router = inject(Router);
   private readonly store = inject(Store);

   // #region Properties (6)

   public lastCheckedUsers = this.store.selectSignal(UserState.getUsers);
   public results: IUserNameWithId[] | null;
   public searchString = '';
   public searchSubscription: Subscription | null;
   public selectedUsers: IUser[] = [];
   public streamMonitor = createMonitor();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Getters And Setters (2)

   public get filteredToUsers() {
      return this.selectedUsers.length !== 0;
   }

   public get selectedUserIds() {
      return this.selectedUsers.map((u) => u.userId);
   }

   // #endregion Public Getters And Setters (2)

   // #region Public Methods (6)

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

   // #endregion Public Methods (6)
}
