import { Component, Input, OnInit, inject } from '@angular/core';
import { IVisualData, IWatchedForum } from '@app/interfaces';
import { EssentialDataService } from '@services/data/essential-data.service';

import { Tooltip } from '../../../../node_modules/bootstrap/dist/js/bootstrap.esm.min.js';
import { TooltipModule } from 'ngx-bootstrap/tooltip';
import { SafeHtmlPipe } from '@pipes/safe-html.pipe';

@Component({
   selector: 'regor-forum-glyph',
   template: `
      @if (forumInfo?.visualData?.icon) {
         <span class="inline-icon" [tooltip]="forumInfo?.name">
            <svg [innerHTML]="forumInfo?.visualData?.icon | safeHtml"></svg>
         </span>
      } @else {
         @if (showFallback) {
            <button class="abbr" [tooltip]="forumInfo?.name || forumId">{{ abbr }}</button>
         }
      }
   `,
   styleUrls: ['./forum-glyph.component.scss'],
   standalone: true,
   imports: [TooltipModule, SafeHtmlPipe],
})
export class ForumGlyphComponent implements OnInit {
   private essentialDataService = inject(EssentialDataService);

   // #region Properties (4)

   @Input() public forumId: string;
   public forumInfo?: IWatchedForum;
   @Input() public showFallback = true;
   @Input() public visualData: IVisualData;

   public get abbr() {
      return this.forumInfo?.name?.substring(0, 2) ?? this.forumId.substring(0, 2) ?? '--';
   }

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {
      this.essentialDataService
         .getForumInfo(this.forumId)
         .subscribe((forumInfo) => (this.forumInfo = forumInfo));
      Array.from(document.querySelectorAll('[data-bs-toggle="tooltip"]')).forEach(
         (tooltipNode) => new Tooltip(tooltipNode),
      );
   }

   // #endregion Public Methods (1)
}
