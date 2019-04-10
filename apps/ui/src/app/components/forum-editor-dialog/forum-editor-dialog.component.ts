import { Component, EventEmitter, OnInit } from "@angular/core";
import { IWatchedForum } from "@app/interfaces";
import { BackendService } from "@services/backend.service";
import { BsModalRef } from "ngx-bootstrap";

@Component({
  selector: "regor-forum-editor-dialog",
  templateUrl: "./forum-editor-dialog.component.html",
  styleUrls: ["./forum-editor-dialog.component.scss"]
})
export class ForumEditorDialogComponent implements OnInit {
  public watchedForum: IWatchedForum;
  public save = new EventEmitter<IWatchedForum>();

  constructor(public bsModalRef: BsModalRef, backendService: BackendService) {
    this.watchedForum = {
      name: "",
      disqusID: "",
      visualData: {
        backgroundColor: "#333333",
        foregroundColor: "#FF9900"
      }
    };
  }

  public ngOnInit() {}
}
