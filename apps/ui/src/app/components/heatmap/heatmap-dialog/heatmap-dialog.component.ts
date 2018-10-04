import {Component, OnInit} from '@angular/core';
import {BsModalRef} from 'ngx-bootstrap';

@Component({
  selector: 'regor-heatmap-dialog',
  templateUrl: './heatmap-dialog.component.html',
  styleUrls: ['./heatmap-dialog.component.scss']
})
export class HeatmapDialogComponent implements OnInit {

  public userId: string;

  constructor(public bsModalRef: BsModalRef) {
  }

  public ngOnInit() {
  }

}
