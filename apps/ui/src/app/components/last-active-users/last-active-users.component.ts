import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IForumAndRecentActivity, IRecentActiveEntry, IWatchedForum } from '@app/interfaces';
import { tileStaggeringAnimations } from '@constants/animations';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { sortBy } from 'lodash';
import { forkJoin } from 'rxjs';

@Component({
  selector: 'regor-last-active-users',
  templateUrl: './last-active-users.component.html',
  styleUrls: ['./last-active-users.component.scss'],
  animations: [tileStaggeringAnimations]
})
export class LastActiveUsersComponent implements OnInit {
  // #region Properties (4)

  public forums: IWatchedForum[] = [];
  public forumsAndActivity: IForumAndRecentActivity[] = [];
  public recentActiveUsersData: IRecentActiveEntry[] = [];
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
    forkJoin(
      this.essentialDataService.getEssentialData(),
      this.userDataService.getRecentActiveUsers()
    )
      .pipe(monitor(this.streamMonitor))
      .subscribe(([essentialData, activeUsers]) => {
        let act: IForumAndRecentActivity[] = essentialData.watchedForums
          .map((forum) => {
            const a = JSON.parse(JSON.stringify(activeUsers));
            const activity = a.filter(
              (x) =>
                x.comments.filter((y) => y.forumId === forum.disqusID).length >
                0
            );
            activity.forEach(
              (x) =>
                (x.comments = x.comments.filter(
                  (y) => y.forumId === forum.disqusID
                ))
            );
            return { forum, activity };
          })
          .filter((x) => x.activity.length > 0);
        act = sortBy(act, (x) => x.activity.length).reverse();
        this.forumsAndActivity = act;
        this.recentActiveUsersData = activeUsers;
        this.forums = essentialData.watchedForums;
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
