import { Component, ElementRef, Input, OnInit, inject, viewChild } from '@angular/core';
import { LiveDataService } from './../../services/live-data.service';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';

@UntilDestroy()
@Component({
   selector: 'regor-spect-logo',
   templateUrl: './spect-logo.component.html',
   styleUrls: ['./spect-logo.component.scss'],
   standalone: true,
})
export class SpectLogoComponent implements OnInit {
   private liveDataService = inject(LiveDataService);

   // #region Properties (2)

   @Input()
   public inverseColor = false;

   // #endregion Public Methods (2)
   private svg = viewChild<ElementRef>('logo');

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public animate(svgId: string) {
      this.svg()
         .nativeElement.getElementById(svgId)
         .animate([{ opacity: '1' }, { opacity: '0' }, { opacity: '1' }], {
            duration: 500,
            iterations: 1,
         });
   }

   public ngOnInit() {
      this.liveDataService.tickEvents.pipe(untilDestroyed(this)).subscribe((tick) => {
         if (tick.eventType === 'COMMENT') {
            this.animate('spect-c');
         } else if (tick.eventType === 'VOTE' && tick.voteDirection === 1) {
            this.animate('spect-s');
         } else if (tick.eventType === 'VOTE' && tick.voteDirection === -1) {
            this.animate('spect-p');
         } else if (tick.eventType === 'TYPING') {
            this.animate('spect-t');
         }
      });
   }

   // #endregion Public Methods (2)
}
