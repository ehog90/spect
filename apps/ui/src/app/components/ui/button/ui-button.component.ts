import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';

export type UiButtonVariant = 'ghost' | 'primary' | 'danger';
export type UiButtonSize = 'sm' | 'lg';

@Component({
   selector: 'regor-ui-button',
   template: `
      <button
         type="button"
         class="ui-btn"
         [class.ui-btn-primary]="variant() === 'primary'"
         [class.ui-btn-danger]="variant() === 'danger'"
         [class.ui-btn-lg]="size() === 'lg'"
         [class.active]="active()"
         [disabled]="disabled()"
      >
         @if (icon(); as resolvedIcon) {
            <fa-icon [icon]="resolvedIcon" />
         }
         <ng-content />
      </button>
   `,
   styleUrls: ['./ui-button.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [FaIconComponent],
})
export class UiButtonComponent {
   // #region Properties (4)

   public readonly active = input(false);
   public readonly disabled = input(false);
   public readonly icon = input<IconProp>();
   public readonly size = input<UiButtonSize>();
   public readonly variant = input<UiButtonVariant>('ghost');

   // #endregion Properties (4)
}
