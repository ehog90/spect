import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { EssentialDataService } from '@services/data/essential-data.service';

import { IEssentialData } from './../../interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

@Component({
   selector: 'regor-announcement',
   template: `
      @if (essentialData?.userNameCacheUpdating) {
         <div class="alert alert-warning flex" role="alert">
            <fa-icon icon="exclamation-triangle" class="mr-2" />
            A felhasználónév-gyorsítótár éppen épül, a felhasználó-keresés ezen idő alatt nem működik.
         </div>
      }
   `,
   styleUrls: ['./announcement.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [FaIconComponent],
})
export class AnnouncementComponent implements OnInit {
   private essentialdataService = inject(EssentialDataService);

   public essentialData: IEssentialData | null = null;

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {
      this.essentialdataService.forceGetEssentialData().subscribe((data) => (this.essentialData = data));
   }

   // #endregion Public Methods (1)
}
