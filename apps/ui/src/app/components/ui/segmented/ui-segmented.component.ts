import { Component, input, model } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';

export interface UiSegmentedOption {
   // #region Properties (3)

   id: string;
   label: string;
   icon?: IconProp;

   // #endregion Properties (3)
}

@Component({
   selector: 'regor-ui-segmented',
   template: `
      <div class="ui-segmented" role="group">
         @for (option of options(); track option.id) {
            <button
               type="button"
               class="ui-segmented-btn"
               [class.active]="selected() === option.id"
               [disabled]="disabled()"
               (click)="choose(option.id)"
            >
               @if (option.icon) {
                  <fa-icon [icon]="option.icon" />
               }
               <span>{{ option.label }}</span>
            </button>
         }
      </div>
   `,
   styleUrls: ['./ui-segmented.component.scss'],
   imports: [FaIconComponent],
})
export class UiSegmentedComponent {
   // #region Properties (3)

   public readonly disabled = input(false);
   public readonly options = input.required<UiSegmentedOption[]>();
   public readonly selected = model.required<string>();

   // #endregion Properties (3)

   // #region Public Methods (1)

   public choose(id: string) {
      if (!this.disabled() && this.selected() !== id) {
         this.selected.set(id);
      }
   }

   // #endregion Public Methods (1)
}
