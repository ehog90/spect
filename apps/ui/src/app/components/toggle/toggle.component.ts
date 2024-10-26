import { Component, EventEmitter, Output, computed, input } from '@angular/core';

@Component({
   selector: 'regor-toggle',
   template: `
      <div class="form-check form-switch">
         <input
            class="form-check-input"
            [checked]="toggleValue()"
            type="checkbox"
            role="switch"
            [id]="id()"
            (click)="toggle()"
            [disabled]="toggleDisabled()"
         />
         <label class="form-check-label" [for]="id()" (click)="!toggleDisabled() && toggle()">{{
            label()
         }}</label>
      </div>
   `,
   styleUrl: './toggle.component.scss',
   standalone: true,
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

   @Output()
   changed = new EventEmitter();

   public toggle() {
      this.changed.emit(true);
   }
}
