import { Component, Input, OnInit } from '@angular/core';
import { ICommentWithPastes, ISavedCommentWithSimilarity } from '@app/interfaces';
import { accordionAnimations } from '@constants/animations';

@Component({
   selector: 'regor-paste-view',
   templateUrl: './paste-view.component.html',
   styleUrls: ['./paste-view.component.scss'],
   animations: accordionAnimations(500),
})
export class PasteViewComponent implements OnInit {
   // #region Properties (2)

   @Input()
   public paste: ICommentWithPastes;
   public pastesVisible = false;

   public get similarComments(): ISavedCommentWithSimilarity[] | null {
      return this.paste?.similarComments;
   }

   // #endregion Properties (2)

   // #region Public Accessors (1)

   public get avgSimilarity() {
      return (
         (this.similarComments?.reduce((curr, prev) => (curr += prev.similarity), 0) ?? 0) /
         (this.similarComments?.length ?? 1)
      );
   }

   // #endregion Public Accessors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {}

   // #endregion Public Methods (1)
}
