import { Component } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';

import { IWatchedForum } from './../../interfaces';
import { ForumSearchTypeaheadComponent } from '../search/forum-search-typeahead/forum-search-typeahead.component';

@Component({
   selector: 'regor-latest-regorings',
   templateUrl: './latest-regorings.component.html',
   styleUrls: ['./latest-regorings.component.scss'],
   standalone: true,
   imports: [ForumSearchTypeaheadComponent, RouterOutlet],
})
export class LatestRegoringsComponent {
   // #region Properties (1)

   // #endregion Properties (1)

   // #region Constructors (1)

   constructor(private router: Router) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public forumSelectionChanged(forumId: string) {
      this.router.navigate(['latest', forumId]);
   }

   public forumSelected(forum: IWatchedForum) {
      this.router.navigate(['latest', forum.disqusID]);
   }

   public allForumSelected() {
      this.router.navigate(['latest', 'all']);
   }

   // #endregion Public Methods (1)
}
