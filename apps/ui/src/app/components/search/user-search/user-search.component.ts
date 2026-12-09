import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { UserNameWithId } from '@app/types/user.type';
import { UserState } from '@app/store/user/user.state';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Store } from '@ngxs/store';
import { UserDataService } from '@services/data/user-data.service';
import { Subject } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { filter, map, switchMap } from 'rxjs/operators';
import { UserResultComponent } from '../../cadre-sheets/user-result/user-result.component';
import { UiButtonComponent } from '../../ui/button/ui-button.component';

@Component({
   selector: 'regor-user-search',
   templateUrl: './user-search.component.html',
   styleUrl: './user-search.component.scss',
   imports: [FaIconComponent, FormsModule, UiButtonComponent, UserResultComponent],
})
export class UserSearchComponent {
   private readonly activatedRoute = inject(ActivatedRoute);
   private readonly userDataService = inject(UserDataService);
   private readonly store = inject(Store);
   private readonly searchRequests$ = new Subject<string>();

   public readonly lastCheckedUsers = this.store.selectSignal(UserState.getUsers);
   public readonly results = signal<UserNameWithId[] | null>(null);
   public readonly searchString = signal('');
   public readonly streamMonitor = createMonitorSignal();
   public readonly skeletonRows = [0, 1, 2, 3, 4, 5];

   constructor() {
      this.searchRequests$
         .pipe(
            switchMap((term) =>
               this.userDataService.searchUserCache(term, 10).pipe(monitorSignal(this.streamMonitor)),
            ),
            filter((users) => users != null),
            map((users) =>
               users.map(
                  (user) =>
                     ({
                        userId: user.userId,
                        userName: user.lastKnownNames.userName,
                        displayName: user.lastKnownNames.displayName,
                     }) as UserNameWithId,
               ),
            ),
            takeUntilDestroyed(),
         )
         .subscribe((users) => this.results.set(users));

      this.activatedRoute.queryParamMap
         .pipe(
            map((params) => params.get('s')),
            filter((term): term is string => !!term),
            takeUntilDestroyed(),
         )
         .subscribe((term) => {
            this.searchString.set(term);
            this.search();
         });
   }

   public clear() {
      this.searchString.set('');
      this.search();
   }

   public search() {
      this.searchRequests$.next(this.searchString());
   }
}
