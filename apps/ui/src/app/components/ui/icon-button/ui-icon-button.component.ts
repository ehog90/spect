import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';

@Component({
   selector: 'regor-ui-icon-button',
   template: `
      <button
         type="button"
         class="ui-icon-btn"
         [class.active]="active()"
         [disabled]="disabled()"
         [attr.aria-label]="ariaLabel()"
      >
         <fa-icon [icon]="icon()" />
      </button>
   `,
   styleUrls: ['./ui-icon-button.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [FaIconComponent],
})
export class UiIconButtonComponent {
   // #region Properties (4)

   public readonly active = input(false);
   public readonly ariaLabel = input<string>();
   public readonly disabled = input(false);
   public readonly icon = input.required<IconProp>();

   // #endregion Properties (4)
}
