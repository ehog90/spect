import {Component, EventEmitter, Input, OnDestroy, OnInit, Output} from '@angular/core';
import {ComponentWithUserStatus} from "../../../components-base";
import {IUser} from '../../../interfaces';
import {createMonitor, monitor} from '../../../rx-extensions';
import {BackendService, UserStatusService} from '../../../services';

@Component({
  selector: 'regor-user-result',
  templateUrl: './user-result.component.html',
  styleUrls: ['./user-result.component.scss']
})
export class UserResultComponent extends ComponentWithUserStatus implements OnInit, OnDestroy {
  @Input()
  public userId: string;
  @Output()
  public click = new EventEmitter();
  @Input()
  public allowRefresh = false;
  @Input()
  public userStatus: IUser;
  @Input()
  public hideProps = false;

  constructor(private backendService: BackendService, userStatusHelperService: UserStatusService) {
    super(userStatusHelperService);
  }

  public ngOnInit() {
    super.ngOnInit();
  }
  public ngOnDestroy() {
    super.ngOnDestroy();
  }
}
