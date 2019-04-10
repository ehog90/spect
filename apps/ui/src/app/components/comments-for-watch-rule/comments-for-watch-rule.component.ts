import { Component, OnInit } from "@angular/core";
import { IComment, IWatchRule } from "@app/interfaces";
import { BsModalRef } from "ngx-bootstrap";


@Component({
  selector: "regor-comments-for-watch-rule",
  templateUrl: "./comments-for-watch-rule.component.html",
  styleUrls: ["./comments-for-watch-rule.component.scss"]
})
export class CommentsForWatchRuleComponent implements OnInit {
  public rule: IWatchRule;
  public comments: IComment[] = [];

  constructor(public modalRef: BsModalRef) {}

  public ngOnInit() {}
}
