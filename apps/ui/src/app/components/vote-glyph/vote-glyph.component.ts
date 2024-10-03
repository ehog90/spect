import { Component, Input, OnInit } from '@angular/core';

import { IVisualData } from './../../interfaces';

@Component({
   selector: 'regor-vote-glyph',
   templateUrl: './vote-glyph.component.html',
   styleUrls: ['./vote-glyph.component.scss'],
   standalone: true,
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
