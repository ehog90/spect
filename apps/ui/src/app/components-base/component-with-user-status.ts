import { OnInit } from '@angular/core';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { UserStatusService } from '@services/user-status.service';
import { filter } from 'rxjs/operators';

import { IUser, IUserForumActivity } from '../interfaces';
import { ObservableComponent } from './observable.component';

export abstract class ComponentWithUserStatus extends ObservableComponent implements OnInit {
   public userStatus: IUser | null;
   public userForumActivity: IUserForumActivity | null;
   public userStatusStreamMonitor = createMonitor();
   public fetchUserForumActivity = false;
   public userForumActivityStreamMonitor = createMonitor();

   public get isDeleted() {
      if (this.userStatus) {
         return this.userStatus.status === 'DELETED';
      }
      return false;
   }

   public get isWatched() {
      if (this.userStatus) {
         return this.userStatus.watched;
      }
      return false;
   }

   protected userId: string;

   protected constructor(private userStatusHelperService: UserStatusService) {
      super();
   }
   public ngOnInit(): void {
      this.addSubscription(
         this.userStatusHelperService.fetchedUserStatuses
            .pipe(
               filter(x => x.userId === this.userId),
               monitor(this.userStatusStreamMonitor)
            )
            .subscribe(result => {
               this.userStatus = result;
               this.userStatusStreamMonitor.isActive = false;
            })
      );
      this.queryUserStatus();
      if (this.fetchUserForumActivity) {
         this.addSubscription(
            this.userStatusHelperService.fetchedForumActivities
               .pipe(
                  filter(x => x.userId === this.userId),
                  monitor(this.userForumActivityStreamMonitor)
               )
               .subscribe(result => {
                  this.userForumActivity = result;
                  this.userForumActivityStreamMonitor.isActive = false;
               })
         );
         this.queryUserForumActivity();
      }
   }

   protected queryUserStatus(): void {
      this.userStatusHelperService.statusQueryUserIds.next(this.userId);
   }
   protected queryUserForumActivity(): void {
      this.userStatusHelperService.forumActivityQueryUserIds.next(this.userId);
   }
}
