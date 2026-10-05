import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';

import { IWatchedForum } from './../../interfaces';
import { UiForumSearchComponent } from '../ui/search/ui-forum-search.component';

@Component({
   selector: 'regor-latest-regorings',
   template: `
      <h2 class="lr-title">Legutóbbi említések</h2>
      <div class="lr-search">
         <regor-ui-forum-search
            (forumSelected)="forumSelected($event)"
            (allForumsSelected)="allForumSelected()"
            [showAllForumsButton]="true"
         />
      </div>
      <router-outlet />
   `,
   styleUrls: ['./latest-regorings.component.scss'],
   imports: [UiForumSearchComponent, RouterOutlet],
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
