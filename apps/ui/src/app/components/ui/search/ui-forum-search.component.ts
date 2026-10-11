import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IWatchedForum } from '@app/interfaces';
import { ToggleEnableInactiveForums } from '@app/store/search/search.actions';
import { SearchState } from '@app/store/search/search.state';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Store } from '@ngxs/store';
import deburr from 'lodash/deburr';
import { RegorTypeaheadDirective } from '@app/overlays/typeahead.directive';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { EssentialDataService } from '@services/data/essential-data.service';

@Component({
   selector: 'regor-ui-forum-search',
   template: `
      <div class="ui-search">
         <span class="ui-search-leading">
            @if (loading()) {
               <fa-icon [icon]="['fas', 'spinner']" animation="spin" />
            } @else if (noResult()) {
               <fa-icon [icon]="['fas', 'frown']" />
            } @else {
               <fa-icon [icon]="['fas', 'globe']" />
            }
         </span>
         <input
            type="search"
            class="ui-search-input"
            [regorTypeahead]="search"
            [typeaheadOptionsLimit]="10"
            [typeaheadWaitMs]="500"
            [typeaheadItemTemplate]="forumTemplate"
            (typeaheadLoading)="changeTypeaheadLoading($event)"
            (typeaheadNoResults)="typeaheadNoResults($event)"
            (typeaheadOnSelect)="typeaheadOnSelect($event)"
            [(ngModel)]="keyword"
            [placeholder]="placeholder()"
         />
         @if (showAllForumsButton()) {
            <button type="button" class="ui-search-action ui-search-all" (click)="allForumsSelected.emit()">
               Összes
            </button>
         }
         <button
            type="button"
            class="ui-search-action"
            [class.active]="enableInactiveForums()"
            (click)="toggleInactiveForums()"
            aria-label="Inaktív fórumok mutatása"
         >
            <fa-icon [icon]="['fas', 'skull-crossbones']" />
         </button>
         @if (keyword()) {
            <button type="button" class="ui-search-action" (click)="clear()" aria-label="Törlés">
               <fa-icon [icon]="['fas', 'times']" />
            </button>
         }
      </div>
      <ng-template #forumTemplate let-model="item">
         <div class="ui-match">
            <span class="ui-match-avatar">
               <regor-forum-glyph
                  [showFallback]="false"
                  [forumId]="model.disqusID"
                  [visualData]="model?.visualData"
               />
            </span>
            <span class="ui-match-texts">
               <span class="ui-match-title">
                  {{ model.name }}
                  @if (model.deactivated) {
                     <fa-icon [icon]="['fas', 'skull-crossbones']" class="ui-match-flag" />
                  }
               </span>
               <span class="ui-match-sub">{{ model.disqusID }}</span>
            </span>
         </div>
      </ng-template>
   `,
   styleUrls: ['./search-box.scss'],
   imports: [FaIconComponent, FormsModule, RegorTypeaheadDirective, ForumGlyphComponent],
})
export class UiForumSearchComponent {
   private eds = inject(EssentialDataService);
   private store = inject(Store);

   // #region Properties (7)

   public readonly enableInactiveForums = this.store.selectSignal(SearchState.getEnableInactiveForums);
   public readonly allForumsSelected = output<void>();
   public readonly forumSelected = output<IWatchedForum>();
   public readonly keyword = signal('');
   public readonly loading = signal(false);
   public readonly noResult = signal(false);
   public readonly placeholder = input('Fórum keresése');
   public readonly showAllForumsButton = input(false);

   // #endregion Properties (7)

   // #region Public Methods (6)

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

   public changeTypeaheadLoading(loading: boolean): void {
      this.loading.set(loading);
      this.noResult.set(false);
   }

   public clear() {
      this.keyword.set('');
   }

   public toggleInactiveForums() {
      this.store.dispatch(new ToggleEnableInactiveForums(!this.enableInactiveForums()));
   }

   public typeaheadNoResults(noResult: boolean): void {
      this.noResult.set(noResult);
   }

   public typeaheadOnSelect(forum: IWatchedForum): void {
      this.forumSelected.emit(forum);
      this.keyword.set('');
   }

   // #endregion Public Methods (6)

   // #region Private Methods (1)

   private filterForum(forum: IWatchedForum, keyword: string, inactives: boolean) {
      return (
         deburr(forum.name.toLocaleLowerCase()).indexOf(keyword) > -1 &&
         (inactives ? true : !forum.deactivated)
      );
   }

   // #endregion Private Methods (1)
}
