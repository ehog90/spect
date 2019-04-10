import { Component, OnInit } from "@angular/core";
import { Router } from "@angular/router";
import { IForumAndRecentActivity, IRecentActiveEntry, IWatchedForum } from "@app/interfaces";
import { tileStaggeringAnimations } from "@constants/animations";
import { createMonitor, monitor } from "@rx/stream-monitor";
import { BackendService } from "@services/backend.service";
import { sortBy } from "lodash";
import { forkJoin } from "rxjs";


@Component({
  selector: "regor-last-active-users",
  templateUrl: "./last-active-users.component.html",
  styleUrls: ["./last-active-users.component.scss"],
  animations: [tileStaggeringAnimations]
})
export class LastActiveUsersComponent implements OnInit {
  public recentActiveUsersData: IRecentActiveEntry[] = [];
  public streamMonitor = createMonitor();
  public forums: IWatchedForum[] = [];

  public forumsAndActivity: IForumAndRecentActivity[] = [];

  constructor(private backendService: BackendService, private router: Router) {}

  public ngOnInit() {
    this.getRecentActiveUsers();
  }

  public getRecentActiveUsers() {
    forkJoin(
      this.backendService.getEssentialData(),
      this.backendService.getRecentActiveUsers()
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

  public openUser(id: string) {
    this.router.navigate(["user-file", id]);
  }
}
