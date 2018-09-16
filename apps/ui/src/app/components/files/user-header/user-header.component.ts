import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {EntityType, IUserInfo, IWatchedEntity} from '../../../interfaces';
import {BackendService} from '../../../services';

@Component({
  selector: 'regor-user-header',
  templateUrl: './user-header.component.html',
  styleUrls: ['./user-header.component.scss']
})
export class UserHeaderComponent implements OnInit {
  @Input()
  public userInfo: IUserInfo | null;
  @Input()
  public watchedEntity: IWatchedEntity | null;
  @Output()
  public headerClick = new EventEmitter();
  public isDeleted = false;
  public get isWatched() {
    return this.watchedEntity != null;
  }

  constructor(public backendService: BackendService) {
  }
  public ngOnInit() {
    if (this.userInfo && !this.watchedEntity) {
      this.backendService.getWatchedEntity(this.userInfo.userId, EntityType.USER).subscribe(x => {
        this.isDeleted = x.status === 'DELETED';
        this.watchedEntity = x;
      });
    }
  }
}
