import { Component, OnInit, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { IVisualData, IWatchedForum } from '@app/interfaces';
import { EssentialDataService } from '@services/data/essential-data.service';

import { RegorTooltipDirective } from '@app/overlays/tooltip.directive';
import { SafeHtmlPipe } from '@pipes/safe-html.pipe';

@Component({
   selector: 'regor-forum-glyph',
   template: `
      @if (forumInfo?.visualData?.icon) {
         <span class="inline-icon" [regorTooltip]="forumInfo?.name">
            <svg [innerHTML]="forumInfo?.visualData?.icon | safeHtml"></svg>
         </span>
      } @else {
         @if (showFallback()) {
            <button class="abbr" [regorTooltip]="forumInfo?.name || forumId()">{{ abbr }}</button>
         }
      }
   `,
   styleUrls: ['./forum-glyph.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [RegorTooltipDirective, SafeHtmlPipe],
})
export class ForumGlyphComponent implements OnInit {
   private essentialDataService = inject(EssentialDataService);

   // #region Properties (4)

   public readonly forumId = input<string>(undefined);
   public forumInfo?: IWatchedForum;
   public readonly showFallback = input(true);
   public readonly visualData = input<IVisualData>(undefined);

   public get abbr() {
      return this.forumInfo?.name?.substring(0, 2) ?? this.forumId().substring(0, 2) ?? '--';
   }

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {
      this.essentialDataService
         .getForumInfo(this.forumId())
         .subscribe((forumInfo) => (this.forumInfo = forumInfo));
   }

   // #endregion Public Methods (1)
}
