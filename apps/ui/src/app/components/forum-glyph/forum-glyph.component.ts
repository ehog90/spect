import {Component, Input} from '@angular/core';
import {GlyphService} from '../../services/glyph.service';

@Component({
  selector: 'regor-forum-glyph',
  templateUrl: './forum-glyph.component.html',
  styleUrls: ['./forum-glyph.component.scss']
})
export class ForumGlyphComponent {
  @Input() public forumId: string;
  @Input() public showFallback = true;


  constructor(public glyphService: GlyphService) {
  }
}
