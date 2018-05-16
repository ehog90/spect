import {Component, Input, OnInit} from '@angular/core';
import {ICommentWithPastes, ISavedComment, ISavedCommentWithSimilarity} from '../interfaces';
import {accordionAnimations} from '../constants/animations';
import {EntityService} from '../entity.service';
import {forumHasGlyph} from '../constants/glyph-helper';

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
  public forumHasGlyph = forumHasGlyph;
  public avgSimilarity = 0;

  constructor(public entityService: EntityService) {
  }
  ngOnInit(): void {
    if (this.paste) {
      this.avgSimilarity = this.paste.similarComments.reduce((p: number, c) => p += c.similarity, 0) / this.paste.similarComments.length;
    }

  }


}
