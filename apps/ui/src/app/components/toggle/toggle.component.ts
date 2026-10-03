import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

@Component({
   selector: 'regor-toggle',
   template: `
      <label class="tg" [class.tg-disabled]="toggleDisabled()">
         <input
            class="tg-input"
            [checked]="toggleValue()"
            type="checkbox"
            role="switch"
            [id]="id()"
            (click)="toggle()"
            [disabled]="toggleDisabled()"
         />
         <span class="tg-track" aria-hidden="true">
            <span class="tg-knob"></span>
         </span>
         <span class="tg-label">{{ label() }}</span>
      </label>
   `,
   styleUrl: './toggle.component.scss',
   standalone: true,
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToggleComponent {
   id = input.required<string>();
   labelToggleOn = input.required<string>();
   labelToggleOff = input.required<string>();
   toggleValue = input.required<boolean>();
   toggleDisabled = input(false);

   label = computed(() => {
      return this.toggleValue() ? this.labelToggleOn() : this.labelToggleOff();
   });

   changed = output<boolean>();

   public toggle() {
      this.changed.emit(true);
   }
}
