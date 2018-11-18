import { Component, OnInit } from '@angular/core';
import {BsModalRef} from "ngx-bootstrap";

@Component({
  selector: 'regor-comment-result-dialog',
  templateUrl: './comment-result-dialog.component.html',
  styleUrls: ['./comment-result-dialog.component.scss']
})
export class CommentResultDialogComponent implements OnInit {

  constructor(public bsModalRef: BsModalRef) { }

  public ngOnInit() {
  }

}
