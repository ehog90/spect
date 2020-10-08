import { Component, ElementRef, Input, OnInit, ViewChild } from '@angular/core';
import { Mixin } from 'ts-mixer';

import { WithDispose } from './../../mixins/with-dispose';
import { LiveDataService } from './../../services/live-data.service';

@Component({
   selector: 'regor-spect-logo',
   templateUrl: './spect-logo.component.html',
   styleUrls: ['./spect-logo.component.scss'],
})
export class SpectLogoComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (2)

   @ViewChild('logo')
   private svg: ElementRef;

   @Input()
   public inverseColor = false;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(private liveDataService: LiveDataService) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public animate(svgId: string) {
      this.svg.nativeElement
         .getElementById(svgId)
         .animate([{ opacity: '1' }, { opacity: '0' }, { opacity: '1' }], {
            duration: 500,
            iterations: 1,
         });
   }

   public ngOnInit() {
      this.liveDataService.tickEvents.pipe(this.addAsDisposable()).subscribe((tick) => {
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
