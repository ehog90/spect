import {Component, Input, OnDestroy, OnInit} from '@angular/core';
import {ComponentWithUserStatus} from '../../components-base';
import {IRecentActiveEntry} from '../../interfaces';
import {UserStatusService} from '../../services';

@Component({
  selector: 'regor-active-user',
  templateUrl: './active-user.component.html',
  styleUrls: ['./active-user.component.scss']
})
export class ActiveUserComponent extends ComponentWithUserStatus implements OnInit, OnDestroy {
  @Input() public data: IRecentActiveEntry;

  constructor(userStatusHelperService: UserStatusService) {
    super(userStatusHelperService);
  }

  public ngOnInit() {
    this.userId = this.data.userId;
    super.ngOnInit();
  }
  public ngOnDestroy() {
    super.ngOnDestroy();
  }
}
