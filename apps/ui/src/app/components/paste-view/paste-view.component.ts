import { Component, Input, OnInit } from '@angular/core';
import { ICommentWithPastes } from '@app/interfaces';
import { maybe } from '@app/maybe/maybe';
import { accordionAnimations } from '@constants/animations';

@Component({
   selector: 'regor-paste-view',
   templateUrl: './paste-view.component.html',
   styleUrls: ['./paste-view.component.scss'],
   animations: accordionAnimations(500)
})
export class PasteViewComponent implements OnInit {
   // #region Properties (2)

   @Input()
   public paste: ICommentWithPastes;
   public pastesVisible = false;

   // #endregion Properties (2)

   // #region Public Accessors (1)

   public get avgSimilarity() {
      return maybe(this.paste)
         .map(p => p.similarComments)
         .map(c => c.reduce((curr, prev) => (curr += prev.similarity), 0) / c.length)
         .orElse(0);
   }

   // #endregion Public Accessors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {}

   // #endregion Public Methods (1)
}
