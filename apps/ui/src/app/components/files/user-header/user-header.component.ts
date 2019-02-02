import { Component, EventEmitter, Input, OnInit, Output } from "@angular/core";
import { IUser } from "../../../interfaces";
import { maybe } from "../../../maybe";
import { BackendService } from "../../../services";

@Component({
  selector: "regor-user-header",
  templateUrl: "./user-header.component.html",
  styleUrls: ["./user-header.component.scss"]
})
export class UserHeaderComponent implements OnInit {
  @Input()
  public userStatus: IUser | null;
  @Input()
  public userId: string | null;
  @Output()
  public headerClick = new EventEmitter();

  public get isWatched() {
    return this.userStatus ? this.userStatus.watched : false;
  }
  public get isDeleted() {
    return this.userStatus ? this.userStatus.status === "DELETED" : false;
  }

  constructor(public backendService: BackendService) {}

  public ngOnInit() {
    if (this.userId) {
      this.backendService
        .getUserData(this.userId, false, false, false)
        .subscribe((x) => (this.userStatus = x));
    }
  }
}
