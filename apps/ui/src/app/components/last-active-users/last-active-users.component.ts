import {Component, OnInit} from '@angular/core';
import {Router} from '@angular/router';
import {sortBy} from 'lodash';
import {forkJoin} from 'rxjs';
import {IForumAndRecentActivity, IRecentActiveEntry, IWatchedEntity} from '../../interfaces';
import {BackendService} from '../../services';


@Component({
  selector: 'regor-last-active-users',
  templateUrl: './last-active-users.component.html',
  styleUrls: ['./last-active-users.component.scss']
})
export class LastActiveUsersComponent implements OnInit {
  public recentActiveUsersData: IRecentActiveEntry[] = [];
  public isBusy = false;
  public forums: IWatchedEntity[] = [];

  public forumsAndActivity: IForumAndRecentActivity[] = [];

  constructor(private backendService: BackendService, private router: Router) {
  }

  public ngOnInit() {
    this.getRecentActiveUsers();
  }

  public getRecentActiveUsers() {
    this.isBusy = true;
    forkJoin(
      this.backendService.getWatchedForums(),
      this.backendService.getRecentActiveUsers(),
    ).subscribe(([forums, activeUsers]) => {
      let act:  IForumAndRecentActivity[] = forums.map(forum => {
        const a = JSON.parse(JSON.stringify(activeUsers));
        const activity = a.filter(x => x.comments.filter(y => y.forumId === forum.entityId).length > 0);
        activity.forEach(x => x.comments = x.comments.filter(y => y.forumId === forum.entityId));
        return {forum, activity};
      }).filter(x => x.activity.length > 0);
      act = sortBy(act, x => x.activity.length).reverse();
      this.forumsAndActivity = act;
      this.isBusy = false;
      this.recentActiveUsersData = activeUsers;
      this.forums = forums;
    }, () => {
      this.isBusy = false;
    });
  }

  public openUser(id: string) {
    this.router.navigate(['user-file', id]);
  }

}
