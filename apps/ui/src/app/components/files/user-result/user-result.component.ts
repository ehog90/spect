import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {IUser, IUserSearch} from '../../../interfaces';
import {createMonitor, monitor} from '../../../rx-extensions';
import {BackendService} from '../../../services';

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
  @Input()
  public userInfo: IUser;
  @Input()
  public hideProps = false;
  public streamMonitor = createMonitor();

  constructor(private backendService: BackendService) {
  }

  public ngOnInit() {

    if (this.result) {
      this.backendService.getUserData(this.result.userId).pipe(
        monitor(this.streamMonitor)
      ).subscribe(x => {
        this.userInfo = x;
      });
    }

  }

}
