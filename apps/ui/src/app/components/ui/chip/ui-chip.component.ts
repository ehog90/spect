import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

@Component({
   selector: 'regor-ui-chip',
   template: `
      <span class="ui-chip">
         <ng-content />
         @if (removable()) {
            <button type="button" class="ui-chip-remove" (click)="removed.emit()" aria-label="Eltávolítás">
               <fa-icon [icon]="['fas', 'times']" />
            </button>
         }
      </span>
   `,
   styleUrls: ['./ui-chip.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [FaIconComponent],
})
export class UiChipComponent {
   // #region Properties (2)

   public readonly removable = input(false);
   public readonly removed = output<void>();

   // #endregion Properties (2)
}
