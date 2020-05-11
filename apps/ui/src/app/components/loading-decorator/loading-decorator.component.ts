import { Component, Input } from '@angular/core';
import { IStreamMonitor } from '@rx/stream-monitor';

@Component({
   selector: 'regor-loading-decorator',
   templateUrl: './loading-decorator.component.html',
   styleUrls: ['./loading-decorator.component.scss'],
})
export class LoadingDecoratorComponent {
   // #region Properties (2)

   @Input()
   public fullWidth = true;
   @Input()
   public streamMonitor: IStreamMonitor;

   // #endregion Properties (2)
}
