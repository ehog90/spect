import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {EntityType, IUserInfo, IWatchedEntity} from '../../../interfaces';
import {BackendService} from '../../../services/backend.service';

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

  constructor(public backendService: BackendService) {
  }
  public ngOnInit() {
    if (this.userInfo) {
      this.backendService.getWatchedEntity(this.userInfo.userId, EntityType.USER).subscribe(x => this.watchedEntity = x);
    }
  }

}
