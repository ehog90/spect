import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IWatchedForum } from '@app/interfaces';
import { ToggleEnableInactiveForums } from '@app/store/search/search.actions';
import { SearchState } from '@app/store/search/search.state';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Store } from '@ngxs/store';
import deburr from 'lodash/deburr';
import { TypeaheadMatch, TypeaheadModule } from 'ngx-bootstrap/typeahead';
import { Observable } from 'rxjs';
import { map, mergeMap } from 'rxjs/operators';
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
            [typeaheadAsync]="true"
            [isAnimated]="true"
            [typeahead]="forumDataSource"
            [typeaheadOptionsLimit]="10"
            [typeaheadWaitMs]="500"
            (typeaheadLoading)="changeTypeaheadLoading($event)"
            (typeaheadNoResults)="typeaheadNoResults($event)"
            (typeaheadOnSelect)="typeaheadOnSelect($event)"
            [typeaheadItemTemplate]="forumTemplate"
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
   imports: [FaIconComponent, FormsModule, TypeaheadModule, ForumGlyphComponent],
})
export class UiForumSearchComponent implements OnInit {
   private eds = inject(EssentialDataService);
   private store = inject(Store);

   // #region Properties (7)

   public readonly enableInactiveForums = this.store.selectSignal(SearchState.getEnableInactiveForums);
   public forumDataSource: Observable<IWatchedForum[]>;
   public readonly allForumsSelected = output<void>();
   public readonly forumSelected = output<IWatchedForum>();
   public readonly keyword = signal('');
   public readonly loading = signal(false);
   public readonly noResult = signal(false);
   public readonly placeholder = input('Fórum keresése');
   public readonly showAllForumsButton = input(false);

   public deburredKeyword = computed(() => deburr(this.keyword().toLocaleLowerCase()));

   // #endregion Properties (7)

   // #region Public Methods (6)

   public changeTypeaheadLoading(loading: boolean): void {
      this.loading.set(loading);
      this.noResult.set(false);
   }

   public clear() {
      this.keyword.set('');
   }

   public ngOnInit() {
      this.forumDataSource = new Observable((observer: any) => {
         observer.next(this.keyword());
      }).pipe(
         mergeMap(() => this.eds.getEssentialData()),
         map((ed) =>
            ed.watchedForums.filter((x) =>
               this.filterForum(x, this.deburredKeyword(), this.enableInactiveForums()),
            ),
         ),
      );
   }

   public toggleInactiveForums() {
      this.store.dispatch(new ToggleEnableInactiveForums(!this.enableInactiveForums()));
   }

   public typeaheadNoResults(noResult: boolean): void {
      this.noResult.set(noResult);
   }

   public typeaheadOnSelect(e: TypeaheadMatch): void {
      this.forumSelected.emit(e.item);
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
