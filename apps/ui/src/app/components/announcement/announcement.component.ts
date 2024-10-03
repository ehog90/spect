import { Component, OnInit } from '@angular/core';
import { EssentialDataService } from '@services/data/essential-data.service';

import { IEssentialData } from './../../interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

@Component({
   selector: 'regor-announcement',
   templateUrl: './announcement.component.html',
   styleUrls: ['./announcement.component.scss'],
   standalone: true,
   imports: [FaIconComponent],
})
export class AnnouncementComponent implements OnInit {
   public essentialData: IEssentialData | null = null;
   // #region Constructors (1)

   constructor(private essentialdataService: EssentialDataService) {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {
      this.essentialdataService.forceGetEssentialData().subscribe((data) => (this.essentialData = data));
   }

   // #endregion Public Methods (1)
}
