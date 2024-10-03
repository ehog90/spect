import { Component, Input } from '@angular/core';
import { StreamMonitor } from 'rxjs-stream-monitor';
import { NgClass } from '@angular/common';

@Component({
   selector: 'regor-loading-decorator',
   templateUrl: './loading-decorator.component.html',
   styleUrls: ['./loading-decorator.component.scss'],
   standalone: true,
   imports: [NgClass],
})
export class LoadingDecoratorComponent {
   // #region Properties (2)

   @Input()
   public fullWidth = true;
   @Input()
   public streamMonitor: StreamMonitor;

   // #endregion Properties (2)
}
