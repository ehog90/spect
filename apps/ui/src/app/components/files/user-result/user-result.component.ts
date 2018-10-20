import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {EntityType, IUserSearch, IWatchedEntity} from '../../../interfaces';
import {createMonitor, monitor} from '../../../rx-extensions';
import {BackendService} from '../../../services';
import {forkJoin} from 'rxjs';

@Component({
  selector: 'regor-user-result',
  templateUrl: './user-result.component.html',
  styleUrls: ['./user-result.component.scss']
})
export class UserResultComponent implements OnInit {

  @Input()
  public result: IUserSearch | null;
  @Output()
  public click = new EventEmitter();
  @Input()
  public allowRefresh = false;
  public watchedUserInfo: IWatchedEntity;
  public isWatched = false;
  public isDeleted = false;
  public isPermanentlySaved = false;
  public streamMonitor = createMonitor();
  public isBusyWithUserInfo = false;
  public isBusyWithLastData = false;

  constructor(private backendService: BackendService) {
  }

  public ngOnInit() {

    if (this.allowRefresh && this.result) {
      this.backendService.getUserInfo(this.result.userId)
        .pipe(monitor(this.streamMonitor))
        .subscribe(x => {
          if (x.result != null) {
            this.result.userId = x.result.userId;
            this.result.lastDisplayName = x.result.knownAs[0].displayName;
            this.result.lastUserName = x.result.knownAs[0].userName;
            this.result.lastSeen = x.result.lastSeen;
            this.isPermanentlySaved = true;
          } else {
            this.isPermanentlySaved = false;
          }
        });
      this.isBusyWithUserInfo = true;
      this.backendService.getUserInfo(this.result.userId).subscribe(x => {
        if (x.result != null) {
          this.result.userId = x.result.userId;
          this.result.lastDisplayName = x.result.knownAs[0].displayName;
          this.result.lastUserName = x.result.knownAs[0].userName;
          this.result.lastSeen = x.result.lastSeen;
          this.isPermanentlySaved = true;
          this.isBusyWithUserInfo = false;
        } else {
          this.isPermanentlySaved = false;
          this.isBusyWithUserInfo = false;
        }
      });
    }
    if (this.result) {
      this.backendService.getWatchedEntity(this.result.userId, EntityType.USER)
        .pipe(monitor(this.streamMonitor))
        this.watchedUserInfo = x;
          this.isWatched = true;
          this.isDeleted = x.status === 'DELETED';
        }, (error) => {
          this.isWatched = false;
          this.isDeleted = false;
        });
        this.isWatched = true;
        this.isDeleted = x.status === 'DELETED';
        this.isBusyWithLastData = false;
      }, (error) => {
        this.isWatched = false;
        this.isDeleted = false;
        this.isBusyWithLastData = false;
      });
    }

  }

}
