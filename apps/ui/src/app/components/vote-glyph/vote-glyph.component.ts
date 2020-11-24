import { Component, Input, OnInit } from '@angular/core';

import { IVisualData } from './../../interfaces';

@Component({
   selector: 'regor-vote-glyph',
   templateUrl: './vote-glyph.component.html',
   styleUrls: ['./vote-glyph.component.scss'],
})
export class VoteGlyphComponent implements OnInit {
   @Input()
   public votes = 5;

   @Input()
   public voteDirection = 1;

   @Input()
   public visualData: IVisualData;

   public get textShiftDownvotes() {
      return 100;
   }

   public get textShiftUpvotes() {
      return 0 + this.calculateUpvoteShift();
   }

   private calculateUpvoteShift() {
      if (this.votes < 10) return 400;
      if (this.votes < 100) return 200;
      return 0;
   }

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {}

   // #endregion Public Methods (1)
}
