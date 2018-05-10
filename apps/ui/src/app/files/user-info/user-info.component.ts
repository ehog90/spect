import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {EntityType, IUserInfo} from '../../interfaces';
import {BackendService} from '../../services/backend.service';
import {HttpErrorResponse} from '@angular/common/http';

@Component({
  selector: 'regor-user-info',
  templateUrl: './user-info.component.html',
  styleUrls: ['./user-info.component.scss']
})
export class UserInfoComponent implements OnInit {
  public hasHeaderAction = false;
  @Input() public userInfo: IUserInfo;
  @Output() public headerClick = new EventEmitter();
  @Output() public getOwnCommentsClick = new EventEmitter();
  @Input() public displayTasks = false;
  public isWatched = false;
  public isBusy: boolean;

  constructor(public backendService: BackendService) {
  }

  ngOnInit(): void {
    this.hasHeaderAction = this.headerClick.observers.length > 0;
    this.checkIsWatched();
  }

  public checkIsWatched() {
    this.backendService.getWatchedEntity(this.userInfo.userId, EntityType.USER).subscribe(u => {
      this.isWatched = true;
    }, (error: HttpErrorResponse) => {
      if (error.status === 404) {
        this.isWatched = false;
      }
    });
  }
}
