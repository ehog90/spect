import { Component, EventEmitter, Input, OnInit, Output } from "@angular/core";
import { IWatchedForum } from "./../../interfaces";
import { BackendService } from "./../../services/backend.service";

@Component({
  selector: "regor-forum-selector",
  templateUrl: "./forum-selector.component.html",
  styleUrls: ["./forum-selector.component.scss"]
})
export class ForumSelectorComponent implements OnInit {
  public forums: IWatchedForum[] = [];
  private _selectedForum = "all";

  @Input()
  public set selectedForum(value: string) {
    this._selectedForum = value;
    this.forumSelect.emit(value);
  }

  public get selectedForum(): string {
    return this._selectedForum;
  }

  @Output()
  public forumSelect = new EventEmitter<string>();

  constructor(private backendService: BackendService) {}
  public ngOnInit() {
    this.backendService
      .getEssentialData()
      .subscribe(
        (essentialData) => (this.forums = essentialData.watchedForums)
      );
  }
}
