import { ChangeDetectionStrategy, Component, Input, OnInit } from '@angular/core';

import { IVisualData } from './../../interfaces';

@Component({
   selector: 'regor-vote-glyph',
   template: `
      @if (voteDirection === 1) {
         <svg
            version="1.1"
            id="Layer_1"
            xmlns="http://www.w3.org/2000/svg"
            xmlns:xlink="http://www.w3.org/1999/xlink"
            x="0px"
            y="0px"
            viewBox="0 0 200 120"
            style="enable-background: new 0 0 200 120"
            xml:space="preserve"
         >
            <text
               [attr.fill]="visualData?.foregroundColor"
               x="100"
               y="85"
               text-anchor="middle"
               class="fill-primary-text"
               font-size="75px"
            >
               {{ votes }}
            </text>
            <g [attr.fill]="visualData?.foregroundColor">
               <polygon points="54,120 97.6,95.8 141.3,120 141.3,90.8 54,90.8" />
               <polygon points="97.6,0 54,24.2 54,29.2 141.3,29.2 141.3,24.2 " />
               <rect x="54" y="29.2" class="fill-opaque" width="87.2" height="61.5" />
            </g>
         </svg>
      }
      @if (voteDirection === -1) {
         <svg
            version="1.1"
            id="Layer_1"
            xmlns="http://www.w3.org/2000/svg"
            xmlns:xlink="http://www.w3.org/1999/xlink"
            x="0px"
            y="0px"
            viewBox="0 0 200 120"
            style="enable-background: new 0 0 200 120"
            xml:space="preserve"
         >
            <text
               [attr.fill]="visualData?.foregroundColor"
               x="100"
               y="85"
               text-anchor="middle"
               class="fill-primary-text"
               font-size="75px"
            >
               {{ votes }}
            </text>
            <g [attr.fill]="visualData?.foregroundColor">
               <polygon points="141.3,0 97.6,24.2 54,0 54,29.2 141.3,29.2 	" />
               <polygon points="97.6,120 141.3,95.8 141.3,90.8 54,90.8 54,95.8 	" />
               <rect x="54" y="29.2" class="fill-opaque" width="87.2" height="61.5" />
            </g>
         </svg>
      }
   `,
   styleUrls: ['./vote-glyph.component.scss'],
   standalone: true,
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VoteGlyphComponent implements OnInit {
   @Input()
   public votes = 5;

   @Input()
   public voteDirection = 1;

   @Input()
   public visualData: IVisualData;

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {}

   // #endregion Public Methods (1)
}
