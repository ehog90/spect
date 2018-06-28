import {Component, Input, OnInit} from '@angular/core';
import {ICommentWithPastes} from '../../interfaces';
import {accordionAnimations} from '../../constants';

@Component({
  selector: 'regor-paste-view',
  templateUrl: './paste-view.component.html',
  styleUrls: ['./paste-view.component.scss'],
  animations: accordionAnimations(500),
})
export class PasteViewComponent implements OnInit {
  @Input()
  public paste: ICommentWithPastes;
  public pastesVisible = false;
  public avgSimilarity = 0;
  public ngOnInit(): void {
  }


}
