import { DatePipe } from '@angular/common';
import { Component, inject, input, output, ChangeDetectionStrategy } from '@angular/core';
import { IThread } from '@app/interfaces';
import { ThreadDataService } from '@services/data/thread-data.service';
import { Observable, scan } from 'rxjs';
import { ForumBadgeComponent } from '../../forum-badge/forum-badge.component';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { UiTypeaheadComponent } from '../typeahead/ui-typeahead.component';

@Component({
   selector: 'regor-ui-thread-search',
   template: `
      <regor-ui-typeahead
         [search]="search"
         [itemTemplate]="threadTemplate"
         [icon]="['fas', 'comments']"
         [placeholder]="placeholder()"
         [limit]="limit()"
         [debounceMs]="400"
         [showPanel]="false"
         (resultsChanged)="resultsChanged.emit($event)"
      />
      <ng-template #threadTemplate let-model="item">
         <div class="ui-typeahead-match">
            <span class="ui-typeahead-match__avatar">
               <regor-forum-glyph [showFallback]="true" [forumId]="model.forumId" />
            </span>
            <span class="ui-typeahead-match__texts">
               <span class="ui-typeahead-match__title">{{ model.cleanTitle }}</span>
               <span class="ui-typeahead-match__sub thread-sub">
                  <span
                     >{{ model.created | date: 'yyyy.MM.dd. HH:mm' }} ·
                     {{ model.commentCount }} hozzászólás</span
                  >
                  <regor-forum-badge [forumId]="model.forumId" [hideActions]="true" [compact]="true" />
               </span>
            </span>
         </div>
      </ng-template>
   `,
   styles: [
      ':host { display: block; min-width: 0; }',
      '.thread-sub { display: flex; flex-wrap: wrap; align-items: center; gap: 0.15rem 0.4rem; min-width: 0; }',
   ],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [UiTypeaheadComponent, ForumGlyphComponent, ForumBadgeComponent, DatePipe],
})
export class UiThreadSearchComponent {
   private threadDataService = inject(ThreadDataService);

   public readonly placeholder = input('Thread keresése');
   public readonly limit = input(10);
   public readonly resultsChanged = output<IThread[] | null>();

   public readonly search = (term: string): Observable<IThread[]> =>
      this.threadDataService
         .searchThreadStream(term, this.limit())
         .pipe(scan((threads, thread) => [...threads, thread], [] as IThread[]));
}
