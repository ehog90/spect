import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {ISavedMedia} from '../../../interfaces';
import {BackendService} from '../../../services/backend.service';

@Component({
  selector: 'regor-media-item',
  templateUrl: './media-item.component.html',
  styleUrls: ['./media-item.component.scss']
})
export class MediaItemComponent implements OnInit {
  @Input()
  public savedMedia: ISavedMedia;
  @Output()
  public click = new EventEmitter();
  constructor(public backendService: BackendService) { }

  public ngOnInit() {
  }

}
