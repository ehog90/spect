import { Component, Input, output, input, ChangeDetectionStrategy } from '@angular/core';
import { IVisualData } from '@app/interfaces';
import { StreamMonitor } from '@rx/stream-monitor';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { ForumColoringDirective } from '../../directives/forum-coloring.directive';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

declare const window;

@Component({
   selector: 'regor-rounded-button',
   template: `
      <span
         class="rounded-button"
         regorForumColoring
         [fgColor]="!invert() ? visualData()?.foregroundColor : visualData()?.backgroundColor"
         [bgColor]="!invert() ? visualData()?.backgroundColor : visualData()?.foregroundColor"
         (click)="open($event)"
         [class.default]="!streamMonitor()?.isActive && !visualData()"
         [class.busy]="streamMonitor()?.isActive"
      >
         @if (faIcon && !streamMonitor()?.isActive) {
            <fa-icon [icon]="faIcon" />
         }
         @if (streamMonitor()?.isActive) {
            <fa-icon icon="spinner" animation="spin" />
         }
         <ng-content />
      </span>
   `,
   styleUrls: ['./rounded-button.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [ForumColoringDirective, FaIconComponent],
})
export class RoundedButtonComponent {
   // #region Properties (7)

   // #endregion Public Methods (1)
   public action = output();
   @Input()
   public faIcon?: IconProp;
   public readonly href = input<string>(undefined);
   public readonly invert = input(false);
   public readonly streamMonitor = input<StreamMonitor>(undefined);
   public readonly tooltip = input<string>(undefined);
   public readonly visualData = input<IVisualData>(undefined);

   // #endregion Properties (7)

   // #region Public Methods (1)

   public openHref() {
      window.open(this.href(), '_blank');
   }

   public open(event: MouseEvent) {
      event.stopPropagation();
      // eslint-disable-next-line @typescript-eslint/no-unused-expressions
      this.streamMonitor()
         ? !this.streamMonitor()?.isActive
            ? this.href()
               ? this.openHref()
               : this.action.emit()
            : event.stopPropagation()
         : this.href()
           ? this.openHref()
           : this.action.emit();
   }

   // #endregion Public Methods (1)
}
