import { Component, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { ForumSelectorComponent } from '@components/forum-selector/forum-selector.component';

@Component({
   selector: 'regor-latest-regorings',
   templateUrl: './latest-regorings.component.html',
   styleUrls: ['./latest-regorings.component.scss']
})
export class LatestRegoringsComponent {
   // #region Properties (1)

   @ViewChild('forumSelector', { static: true })
   public forumSelector: ForumSelectorComponent;

   // #endregion Properties (1)

   // #region Constructors (1)

   constructor(private router: Router) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public forumSelectionChanged(forumId: string) {
      this.router.navigate(['latest', forumId]);
   }

   // #endregion Public Methods (1)
}
