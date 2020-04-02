import { Component, Input } from '@angular/core';
import { IVisualData } from '@app/interfaces';
import { maybe } from '@maybe/maybe';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { GlyphService } from '@services/glyph.service';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Component({
   selector: 'regor-forum-glyph',
   templateUrl: './forum-glyph.component.html',
   styleUrls: ['./forum-glyph.component.scss']
})
export class ForumGlyphComponent {
   // #region Properties (3)

   @Input() public forumId: string;
   @Input() public showFallback = true;
   @Input() public visualData: IVisualData;

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(
      public glyphService: GlyphService,
      private essentialDataService: EssentialDataService,
      private backendService: BackendService
   ) {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get forumName(): Observable<string> {
      return this.essentialDataService.getEssentialData().pipe(
         map(x =>
            maybe(x.watchedForums.find(f => f.disqusID === this.forumId))
               .map(f => f.name)
               .orElse(this.forumId)
         )
      );
   }

   // #endregion Public Accessors (1)
}
