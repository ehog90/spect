import { filter } from 'rxjs/operators';

import { IUser, IUserForumActivity } from '../interfaces';
import { createMonitor, monitor } from '../rx-extensions/stream-monitor';
import { UserStatusService } from './../services/user-status.service';
import { Constructor } from './mixins.base';
import { WithAutoDispose } from './with-dispose';

export function WithUserStatus<T extends Constructor<{}>>(Base: T = class {} as any) {
   return class extends WithAutoDispose() {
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

      protected userId: string;

      protected constructor(private userStatusHelperService: UserStatusService) {
         super();
      }
      public ngOnInit(): void {
         this.userStatusHelperService.fetchedUserStatuses
            .pipe(
               filter((x) => x.userId === this.userId),
               monitor(this.userStatusStreamMonitor),
               this.addAsDisposable()
            )
            .subscribe((result) => {
               this.userStatus = result;
               this.userStatusStreamMonitor.isActive = false;
            });
         this.queryUserStatus();
         if (this.fetchUserForumActivity) {
            this.userStatusHelperService.fetchedForumActivities
               .pipe(
                  filter((x) => x.userId === this.userId),
                  monitor(this.userForumActivityStreamMonitor),
                  this.addAsDisposable()
               )
               .subscribe((result) => {
                  this.userForumActivity = result;
                  this.userForumActivityStreamMonitor.isActive = false;
               });
            this.queryUserForumActivity();
         }
      }

      protected queryUserStatus(): void {
         console.info('USER STATUS QUERY', this.userId);
         this.userStatusHelperService.statusQueryUserIds.next(this.userId);
      }
      protected queryUserForumActivity(): void {
         this.userStatusHelperService.forumActivityQueryUserIds.next(this.userId);
      }
   };
}
