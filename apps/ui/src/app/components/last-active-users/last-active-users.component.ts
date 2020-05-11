import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IRecentUserActivityUserEntry, IWatchedForum } from '@app/interfaces';
import { tileStaggeringAnimations } from '@constants/animations';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { first } from 'ix/iterable';
import { forkJoin } from 'rxjs';
import { map } from 'rxjs/operators';

@Component({
   selector: 'regor-last-active-users',
   templateUrl: './last-active-users.component.html',
   styleUrls: ['./last-active-users.component.scss'],
   animations: [tileStaggeringAnimations],
})
export class LastActiveUsersComponent implements OnInit {
   // #region Properties (4)

   public forums: IWatchedForum[] = [];
   public forumsAndActivity: [IWatchedForum, IRecentUserActivityUserEntry[]][] = [];
   public streamMonitor = createMonitor();

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor(
      private essentialDataService: EssentialDataService,
      private router: Router,
      private userDataService: UserDataService
   ) {}

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public getRecentActiveUsers() {
      forkJoin([this.essentialDataService.getEssentialData(), this.userDataService.getRecentUserActivity()])
         .pipe(
            monitor(this.streamMonitor),
            map(([essentialData, userActivity]) => {
               return userActivity.map<[IWatchedForum, IRecentUserActivityUserEntry[]]>((a) => [
                  first(essentialData.watchedForums, (f) => f.disqusID === a.forumId),
                  a.activity,
               ]);
            })
         )
         .subscribe((data) => {
            this.forumsAndActivity = data;
         });
   }

   public ngOnInit() {
      this.getRecentActiveUsers();
   }

   public openUser(id: string) {
      this.router.navigate(['user-file', id]);
   }

   // #endregion Public Methods (3)
}
