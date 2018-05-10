import {Component, Input} from '@angular/core';
import {ICommentWithPastes} from '../interfaces';
import {accordionAnimations} from '../constants/animations';
import {EntityService} from '../entity.service';
import {forumHasGlyph} from '../constants/glyph-helper';

@Component({
  selector: 'regor-paste-view',
  templateUrl: './paste-view.component.html',
  styleUrls: ['./paste-view.component.scss'],
  animations: accordionAnimations(500),
})
export class PasteViewComponent {
  @Input()
  public paste: ICommentWithPastes;
  public pastesVisible = false;
  public forumHasGlyph = forumHasGlyph;
  constructor(public entityService: EntityService) {}

}
