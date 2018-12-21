import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';

import { IMedia } from '../../../interfaces';
import { BackendService } from '../../../services';

@Component({
  selector: "regor-media-item",
  templateUrl: "./media-item.component.html",
  styleUrls: ["./media-item.component.scss"]
})
export class MediaItemComponent implements OnInit {
  @Input()
  public savedMedia: IMedia;
  @Input()
  public hideDetails = false;
  @Output()
  public click = new EventEmitter();
  constructor(public backendService: BackendService) {}

  public ngOnInit() {}
}
