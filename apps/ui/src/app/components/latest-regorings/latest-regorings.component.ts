import { Component, OnInit } from "@angular/core";
import { IWatchedForum } from "../../interfaces";
import { BackendService } from "../../services";

@Component({
  selector: "regor-latest-regorings",
  templateUrl: "./latest-regorings.component.html",
  styleUrls: ["./latest-regorings.component.scss"]
})
export class LatestRegoringsComponent implements OnInit {
  public forums: IWatchedForum[];

  constructor(private backendService: BackendService) {}

  public ngOnInit() {
    this.backendService
      .getAllWatchedForums()
      .subscribe((forums) => (this.forums = forums));
  }
}
