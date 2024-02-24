import { Component, EventEmitter, Output, computed, input } from '@angular/core';

@Component({
   selector: 'regor-toggle',
   templateUrl: './toggle.component.html',
   styleUrl: './toggle.component.scss',
})
export class ToggleComponent {
   id = input.required<string>();
   labelToggledOn = input.required<string>();
   labelTogglefOff = input.required<string>();
   toggleValue = input.required<boolean>();

   label = computed(() => {
      return this.toggleValue() ? this.labelToggledOn() : this.labelTogglefOff();
   });

   @Output()
   changed = new EventEmitter();

   public toggle() {
      this.changed.emit(true);
   }
}
