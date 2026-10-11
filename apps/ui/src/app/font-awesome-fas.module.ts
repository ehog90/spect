import { NgModule, inject } from '@angular/core';
import { FontAwesomeModule, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';

@NgModule({
   imports: [FontAwesomeModule],
   exports: [FontAwesomeModule],
   bootstrap: [],
})
export class FontAwesomeFasModule {
   constructor() {
      const library = inject(FaIconLibrary);

      library.addIconPacks(fas);
   }
}
