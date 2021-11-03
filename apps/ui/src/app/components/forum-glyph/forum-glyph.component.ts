import { Component, Input } from '@angular/core';
import { IVisualData } from '@app/interfaces';
import { EssentialDataService } from '@services/data/essential-data.service';
import { GlyphService } from '@services/glyph.service';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Component({
   selector: 'regor-forum-glyph',
   templateUrl: './forum-glyph.component.html',
   styleUrls: ['./forum-glyph.component.scss'],
})
export class ForumGlyphComponent {
   // #region Properties (3)

   @Input() public forumId: string;
   @Input() public showFallback = true;
   @Input() public visualData: IVisualData;
   @Input() public icon?: string;

   public get svgIcon() {
      return this.icon ?? this.visualData?.icon;
   }

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(public glyphService: GlyphService, private essentialDataService: EssentialDataService) {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get forumName(): Observable<string> {
      return this.essentialDataService
         .getForumInfo(this.forumId)
         .pipe(map((forum) => forum?.name ?? this.forumId));
   }

   // #endregion Public Accessors (1)
}
