import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';

import { IWatchedForum } from './../../interfaces';
import { ForumSearchTypeaheadComponent } from '../search/forum-search-typeahead/forum-search-typeahead.component';

@Component({
   selector: 'regor-latest-regorings',
   template: `
      <h2 class="text-primary">Legutóbbi említések</h2>
      <div class="row mb-2">
         <div class="col-12">
            <regor-forum-search-typeahead
               (forumSelected)="forumSelected($event)"
               (allForumSelected)="allForumSelected()"
               [showAllForumsButton]="true"
            ></regor-forum-search-typeahead>
         </div>
      </div>
      <router-outlet></router-outlet>
   `,
   styleUrls: ['./latest-regorings.component.scss'],
   standalone: true,
   imports: [ForumSearchTypeaheadComponent, RouterOutlet],
})
export class LatestRegoringsComponent {
   private router = inject(Router);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #region Properties (1)

   // #endregion Properties (1)

   // #region Constructors (1)

   constructor() {}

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
