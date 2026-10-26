import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IThread } from '@app/interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ThreadDataService } from '@services/data/thread-data.service';
import { RegorTypeaheadDirective } from '@app/overlays/typeahead.directive';
import { Observable } from 'rxjs';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';

@Component({
   selector: 'regor-ui-thread-search',
   template: `
      <div class="ui-search">
         <span class="ui-search-leading">
            @if (loading()) {
               <fa-icon [icon]="['fas', 'spinner']" animation="spin" />
            } @else if (noResult()) {
               <fa-icon [icon]="['fas', 'frown']" />
            } @else {
               <fa-icon [icon]="['fas', 'comments']" />
            }
         </span>
         <input
            type="search"
            class="ui-search-input"
            [regorTypeahead]="search"
            [typeaheadOptionsLimit]="limit()"
            [typeaheadWaitMs]="400"
            [typeaheadItemTemplate]="threadTemplate"
            (typeaheadLoading)="changeTypeaheadLoading($event)"
            (typeaheadNoResults)="typeaheadNoResults($event)"
            (typeaheadOnSelect)="typeaheadOnSelect($event)"
            [(ngModel)]="keyword"
            [placeholder]="placeholder()"
         />
         @if (keyword()) {
            <button type="button" class="ui-search-action" (click)="clear()" aria-label="Törlés">
               <fa-icon [icon]="['fas', 'times']" />
            </button>
         }
      </div>
      <ng-template #threadTemplate let-model="item">
         <div class="ui-match">
            <span class="ui-match-avatar">
               <regor-forum-glyph [showFallback]="true" [forumId]="model.forumId" />
            </span>
            <span class="ui-match-texts">
               <span class="ui-match-title">{{ model.cleanTitle }}</span>
               <span class="ui-match-sub">{{ model.commentCount }} hozzászólás · {{ model.forumId }}</span>
            </span>
         </div>
      </ng-template>
   `,
   styleUrls: ['./search-box.scss'],
   imports: [FaIconComponent, FormsModule, RegorTypeaheadDirective, ForumGlyphComponent],
})
export class UiThreadSearchComponent {
   private threadDataService = inject(ThreadDataService);

   public readonly keyword = signal('');
   public readonly loading = signal(false);
   public readonly noResult = signal(false);
   public readonly placeholder = input('Thread keresése');
   public readonly limit = input(10);
   public readonly threadSelected = output<IThread>();

   public readonly search = (term: string): Observable<IThread[]> =>
      this.threadDataService.searchThread(term, this.limit());

   public changeTypeaheadLoading(loading: boolean): void {
      this.loading.set(loading);
      this.noResult.set(false);
   }

   public clear() {
      this.keyword.set('');
   }

   public typeaheadNoResults(noResult: boolean): void {
      this.noResult.set(noResult);
   }

   public typeaheadOnSelect(thread: IThread): void {
      this.threadSelected.emit(thread);
      this.keyword.set('');
   }
}
