import {Component, Input, OnInit} from '@angular/core';
import {find} from 'lodash';
import {IVisualData} from '../../interfaces';
import {BackendService, GlyphService} from '../../services';

@Component({
  selector: 'regor-forum-glyph',
  templateUrl: './forum-glyph.component.html',
  styleUrls: ['./forum-glyph.component.scss']
})
export class ForumGlyphComponent implements OnInit {
  @Input() public forumId: string;
  @Input() public showFallback = true;
  @Input() public visualData: IVisualData;
  @Input() public automaticColoring = false;
  @Input() public foregroundColored = false;

  constructor(public glyphService: GlyphService,
              private backendService: BackendService) {
  }

  public ngOnInit() {
    this.backendService.getAllWatchedForums()
      .subscribe(x => {
        const res = find(x, y => y.disqusID === this.forumId);
        res ? this.visualData = res.visualData : res.visualData = null;
      });
  }
}
