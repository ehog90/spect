import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';

import { IComment } from '../../interfaces';
import { createMonitor } from '../../rx-extensions';

@Component({
  selector: "regor-comments-with-pagination",
  templateUrl: "./comments-with-pagination.component.html",
  styleUrls: ["./comments-with-pagination.component.scss"]
})
export class CommentsWithPaginationComponent implements OnInit {
  @Input() public limit = 0;
  @Input() public offset = 0;
  @Input() public comments: IComment[] = [];
  @Input() public streamMonitor = createMonitor();
  @Input() public hasMoreResults = false;
  @Output() public nextPage = new EventEmitter();
  @Input() public highlights: string[] | null;

  constructor() {}

  public ngOnInit() {}
}
