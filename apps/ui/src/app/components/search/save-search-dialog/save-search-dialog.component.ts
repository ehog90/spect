import { Component, afterNextRender, computed, inject, input, linkedSignal, viewChild, ElementRef } from '@angular/core';
import { RegorModalRef } from '@app/overlays/modal-ref';
import { SavedSearchQuery } from '@app/types/search.type';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Subject } from 'rxjs';

import { UiButtonComponent } from '../../ui/button/ui-button.component';
import { SavedSearchSummaryComponent } from '../saved-search-summary/saved-search-summary.component';

export const SAVED_SEARCH_NAME_MAX_LENGTH = 80;
const SUGGESTION_MAX_LENGTH = 40;

const suggestName = (query: SavedSearchQuery): string => {
   const text = query.texts
      .map((t) => t.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join(', ');
   if (text) {
      return text.length > SUGGESTION_MAX_LENGTH ? `${text.slice(0, SUGGESTION_MAX_LENGTH - 1)}…` : text;
   }
   if (query.userIds.length > 0) {
      return `${query.userIds.length} felhasználó kommentjei`;
   }
   return `${query.forumIds.length} fórum kommentjei`;
};

@Component({
   selector: 'regor-save-search-dialog',
   template: `
      <div class="ssd">
         <div class="ssd-body">
            <div class="ssd-field">
               <label class="ssd-label" for="saved-search-name">Név</label>
               <input
                  #nameInput
                  id="saved-search-name"
                  name="savedSearchName"
                  type="text"
                  class="ssd-input"
                  autocomplete="off"
                  enterkeyhint="done"
                  placeholder="pl. Regor kommentek"
                  [maxLength]="maxLength"
                  [value]="name()"
                  (input)="name.set(nameInput.value)"
                  (keydown.enter)="submit()"
               />
            </div>
            <section class="ssd-summary" aria-label="A mentendő keresés">
               <h5 class="ssd-section-title"><fa-icon [icon]="['fas', 'filter']" />Feltételek</h5>
               <regor-saved-search-summary [query]="query()" [expanded]="true" />
            </section>
         </div>
         <div class="ssd-footer">
            <regor-ui-button (click)="cancel()">Mégse</regor-ui-button>
            <regor-ui-button
               id="save-search-confirm"
               variant="primary"
               [icon]="['fas', 'bookmark']"
               [disabled]="!isValid()"
               (click)="submit()"
            >
               Mentés
            </regor-ui-button>
         </div>
      </div>
   `,
   styleUrls: ['./save-search-dialog.component.scss'],
   imports: [FaIconComponent, SavedSearchSummaryComponent, UiButtonComponent],
})
export class SaveSearchDialogComponent {
   private readonly modalRef = inject(RegorModalRef);
   private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

   public readonly maxLength = SAVED_SEARCH_NAME_MAX_LENGTH;
   public readonly query = input.required<SavedSearchQuery>();
   public readonly save = new Subject<string>();

   public readonly name = linkedSignal(() => suggestName(this.query()));
   public readonly isValid = computed(() => this.name().trim().length > 0);

   constructor() {
      afterNextRender(() => {
         const field = this.nameInput()?.nativeElement;
         field?.focus();
         field?.select();
      });
   }

   public cancel() {
      this.modalRef.hide();
   }

   public submit() {
      if (!this.isValid()) {
         return;
      }
      this.save.next(this.name().trim());
      this.modalRef.hide();
   }
}
