import { Component, EventEmitter, Input, OnInit, Output } from "@angular/core";
import { IUser } from "../../../interfaces";
import { BackendService } from "../../../services";

@Component({
  selector: "regor-user-header",
  templateUrl: "./user-header.component.html",
  styleUrls: ["./user-header.component.scss"]
})
export class UserHeaderComponent implements OnInit {
  @Input()
  public userStatus: IUser | null;
  @Output()
  public headerClick = new EventEmitter();
  public isDeleted = false;

  public get isWatched() {
    return this.userStatus && this.userStatus.watched;
  }

  constructor(public backendService: BackendService) {}

  public ngOnInit() {}
}
