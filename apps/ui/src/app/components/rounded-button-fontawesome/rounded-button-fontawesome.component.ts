import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IVisualData } from '@app/interfaces';
import { StreamMonitor } from 'rxjs-stream-monitor';
import { IconProp } from '@fortawesome/fontawesome-svg-core';

declare const window;

@Component({
   selector: 'regor-rounded-button-fontawesome',
   templateUrl: './rounded-button-fontawesome.component.html',
   styleUrls: ['./rounded-button-fontawesome.component.scss'],
})
export class RoundedButtonFontawesomeComponent {
   // #region Properties (7)

   @Output()
   public action = new EventEmitter();
   @Input()
   public faIcon: IconProp = 'comment';
   @Input()
   public href: string;
   @Input() public invert = false;
   @Input()
   public streamMonitor: StreamMonitor;
   @Input()
   public tooltip: string;
   @Input() public visualData: IVisualData;

   // #endregion Properties (7)

   // #region Public Methods (1)

   public openHref() {
      window.open(this.href, '_blank');
   }

   // #endregion Public Methods (1)
}
