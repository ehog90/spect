import { NgModule, inject } from '@angular/core';
import { FontAwesomeModule, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';

@NgModule({
   imports: [FontAwesomeModule],
   exports: [FontAwesomeModule],
   bootstrap: [],
})
export class FontAwesomeFasModule {
   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   constructor() {
      const library = inject(FaIconLibrary);

      library.addIconPacks(fas);
   }
}
