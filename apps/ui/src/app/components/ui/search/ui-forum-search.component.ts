import { Component, inject, input, output, ChangeDetectionStrategy } from '@angular/core';
import { IWatchedForum } from '@app/interfaces';
import { ToggleEnableInactiveForums } from '@app/store/search/search.actions';
import { SearchState } from '@app/store/search/search.state';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Store } from '@ngxs/store';
import deburr from 'lodash/deburr';
import { UiTypeaheadComponent } from '../typeahead/ui-typeahead.component';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { EssentialDataService } from '@services/data/essential-data.service';

@Component({
   selector: 'regor-ui-forum-search',
   template: `
      <regor-ui-typeahead
         [search]="search"
         [itemTemplate]="forumTemplate"
         [icon]="['fas', 'globe']"
         [placeholder]="placeholder()"
         [debounceMs]="500"
         (selected)="forumSelected.emit($event)"
      >
         @if (showAllForumsButton()) {
            <button
               type="button"
               class="ui-typeahead__action ui-typeahead__action--text"
               (click)="allForumsSelected.emit()"
            >
               Összes
            </button>
         }
         <button
            type="button"
            class="ui-typeahead__action"
            [class.active]="enableInactiveForums()"
            (click)="toggleInactiveForums()"
            aria-label="Inaktív fórumok mutatása"
         >
            <fa-icon [icon]="['fas', 'skull-crossbones']" />
         </button>
      </regor-ui-typeahead>
      <ng-template #forumTemplate let-model="item">
         <div class="ui-typeahead-match">
            <span class="ui-typeahead-match__avatar">
               <regor-forum-glyph
                  [showFallback]="false"
                  [forumId]="model.disqusID"
                  [visualData]="model?.visualData"
               />
            </span>
            <span class="ui-typeahead-match__texts">
               <span class="ui-typeahead-match__title">
                  {{ model.name }}
                  @if (model.deactivated) {
                     <fa-icon [icon]="['fas', 'skull-crossbones']" class="ui-typeahead-match__flag" />
                  }
               </span>
               <span class="ui-typeahead-match__sub">{{ model.disqusID }}</span>
            </span>
         </div>
      </ng-template>
   `,
   styles: [':host { display: block; min-width: 0; }'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [FaIconComponent, UiTypeaheadComponent, ForumGlyphComponent],
})
export class UiForumSearchComponent {
   private eds = inject(EssentialDataService);
   private store = inject(Store);

   // #region Properties (4)

   public readonly enableInactiveForums = this.store.selectSignal(SearchState.getEnableInactiveForums);
   public readonly allForumsSelected = output<void>();
   public readonly forumSelected = output<IWatchedForum>();
   public readonly placeholder = input('Fórum keresése');
   public readonly showAllForumsButton = input(false);

   // #endregion Properties (4)

   // #region Public Methods (3)

   public readonly search = (term: string): Observable<IWatchedForum[]> =>
      this.eds
         .getEssentialData()
         .pipe(
            map((ed) =>
               ed.watchedForums.filter((x) =>
                  this.filterForum(x, deburr(term.toLocaleLowerCase()), this.enableInactiveForums()),
               ),
            ),
         );

   public toggleInactiveForums() {
      this.store.dispatch(new ToggleEnableInactiveForums(!this.enableInactiveForums()));
   }

   // #endregion Public Methods (3)

   // #region Private Methods (1)

   private filterForum(forum: IWatchedForum, keyword: string, inactives: boolean) {
      return (
         deburr(forum.name.toLocaleLowerCase()).indexOf(keyword) > -1 &&
         (inactives ? true : !forum.deactivated)
      );
   }

   // #endregion Private Methods (1)
}
