import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {IUserInfo} from '../../interfaces';
import {BackendService} from '../../services';

@Component({
  selector: 'regor-inline-user-entry',
  templateUrl: './inline-user-entry.component.html',
  styleUrls: ['./inline-user-entry.component.scss']
})
export class InlineUserEntryComponent implements OnInit {

  @Input() public userId: string;
  @Output() public delete = new EventEmitter<string>();
  public userInfo: IUserInfo;

  constructor(private backendService: BackendService) {
  }

  public ngOnInit() {
    this.backendService.getUserInfo(this.userId).subscribe(x => {
      if (x.result != null) {
        this.userInfo = x.result;
      }
    });
  }

}
