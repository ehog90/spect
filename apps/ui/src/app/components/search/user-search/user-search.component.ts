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
   template: `
      <h2 class="text-primary">Akták keresése</h2>
      <div class="form-row mb-1">
         <div class="col-12">
            <div class="input-group spect-input mb-1 mb-md-2">
               <div class="d-flex">
                  @for (user of selectedUsers; track user) {
                     <span
                        class="badge rounded-pill bg-primary d-flex justify-content-center align-items-center mb-1 me-1 mb-md-2 me-md-2"
                     >
                        <img
                           class="img-fluid rounded-circle avatar me-1"
                           [regorProfilePicture]="user?.lastKnownNames?.userName"
                           pictureTarget="SRC"
                           [alt]="user?.lastKnownNames?.userName"
                        />
                        <span class="text-secondary me-2"> {{ user.lastKnownNames.displayName }}</span>
                        <span class="text-secondary pointer" (click)="removeUser(user)">
                           <fa-icon [icon]="['fas', 'trash']"></fa-icon>
                        </span>
                     </span>
                  }
               </div>
            </div>
            <div class="input-group spect-input">
               <input
                  type="text"
                  #userSearchField
                  class="form-control form-control-lg spect-input empty"
                  [ngClass]="{ empty: true }"
                  placeholder="Keresés"
                  [(ngModel)]="searchString"
                  (keyup.enter)="search()"
               />
               @if (searchString || filteredToUsers) {
                  <span class="input-group-text text-lg-center search" (click)="search()">
                     <fa-icon [icon]="['fas', 'search']"></fa-icon>
                  </span>
               }
               @if (searchString || filteredToUsers) {
                  <span class="input-group-text text-lg-center search" (click)="clear()">
                     <fa-icon [icon]="['fas', 'trash']"></fa-icon>
                  </span>
               }
            </div>
         </div>
      </div>
      <div class="row mt-2">
         <div class="col-12 col-lg-6">
            @if (results === null) {
               <h4 class="text-primary mb-2 mt-2 mb-md-3 mt-md-3 d-none d-xl-block">
                  <fa-icon [icon]="['fas', 'search']" class="me-1 me-md-2"></fa-icon>
                  A keresési eredmények itt jelennek meg.
               </h4>
            }
            @if (!streamMonitor.isActive) {
               <div>
                  @if (results?.length === 0) {
                     <h4 class="text-primary mb-2 mt-2 mb-md-3 mt-md-3">
                        <fa-icon [icon]="['fas', 'exclamation-triangle']" class="me-1 me-md-2"></fa-icon>
                        Nincs találat.
                     </h4>
                  }
                  @if (results?.length > 0 && results?.length < 100) {
                     <h4 class="text-primary mb-2 mt-2 mb-md-3 mt-md-3">
                        <fa-icon [icon]="['fas', 'users']" class="me-1 me-md-2"></fa-icon>
                        {{ results?.length }} találat
                     </h4>
                  }
               </div>
            }
            <regor-loading-decorator class="mt-1 mb-1 mt-md-5 mb-md-5" [streamMonitor]="streamMonitor">
            </regor-loading-decorator>
            @for (result of results; track result) {
               <regor-user-result [user]="result" [allowRefresh]="true" [extraContent]="false">
               </regor-user-result>
            }
         </div>
         <div class="col-12 col-lg-6">
            @if (lastCheckedUsers()?.length > 0) {
               <div>
                  <h4 class="text-primary mb-2 mt-2 mb-md-3 mt-md-3">
                     <fa-icon [icon]="['fas', 'eye']" class="me-1 me-md-2"></fa-icon> Legutolsó megtekintések
                  </h4>
                  @for (user of lastCheckedUsers(); track user) {
                     <regor-user-result [user]="user" [allowRefresh]="true" [extraContent]="false">
                     </regor-user-result>
                  }
               </div>
            }
         </div>
      </div>
   `,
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
