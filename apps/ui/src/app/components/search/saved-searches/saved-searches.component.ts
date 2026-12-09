import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommentSearchContext } from '@app/entities/comment-search-context';
import { SavedSearch } from '@app/types/search.type';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { agoLabel } from '@helpers/ago-label';
import { SavedSearchDataService } from '@services/data/saved-search-data.service';

import { UiButtonComponent } from '../../ui/button/ui-button.component';
import { SavedSearchSummaryComponent } from '../saved-search-summary/saved-search-summary.component';

type SavedSearchCard = {
   search: SavedSearch;
   /** The `s` query parameter of the comment search page, so a click is a plain navigation. */
   param: string;
   usage: string;
};

@Component({
   selector: 'regor-saved-searches',
   templateUrl: './saved-searches.component.html',
   styleUrls: ['./saved-searches.component.scss'],
   imports: [FaIconComponent, RouterLink, SavedSearchSummaryComponent, UiButtonComponent],
})
export class SavedSearchesComponent implements OnInit {
   private readonly dataService = inject(SavedSearchDataService);
   private readonly router = inject(Router);

   public readonly skeletons = [0, 1, 2, 3, 4, 5];
   public readonly searches = signal<SavedSearch[]>([]);
   public readonly loaded = signal(false);
   public readonly failed = signal(false);
   private readonly deletingIds = signal<ReadonlySet<string>>(new Set());

   public readonly cards = computed<SavedSearchCard[]>(() =>
      this.searches().map((search) => ({
         search,
         param: CommentSearchContext.fromSavedQuery(search.query).toBase64(),
         usage: search.lastUsedAt ? `${agoLabel(search.lastUsedAt)} használva` : 'Még nem használt',
      })),
   );

   public ngOnInit() {
      this.load();
   }

   public load() {
      this.failed.set(false);
      this.dataService.getSavedSearches().subscribe({
         next: (searches) => {
            this.searches.set(searches);
            this.loaded.set(true);
         },
         error: () => this.failed.set(true),
      });
   }

   public newSearch() {
      this.router.navigate(['/comment-search']);
   }

   public isDeleting(id: string): boolean {
      return this.deletingIds().has(id);
   }

   public markUsed(search: SavedSearch) {
      this.dataService.markUsed(search.id).subscribe({ error: () => undefined });
   }

   public remove(search: SavedSearch) {
      if (this.isDeleting(search.id) || !confirm(`Biztosan törlöd ezt a keresést: ${search.name}?`)) {
         return;
      }
      this.setDeleting(search.id, true);
      this.dataService.deleteSavedSearch(search.id).subscribe({
         next: () => {
            this.searches.update((searches) => searches.filter((s) => s.id !== search.id));
            this.setDeleting(search.id, false);
         },
         error: () => this.setDeleting(search.id, false),
      });
   }

   private setDeleting(id: string, deleting: boolean) {
      this.deletingIds.update((ids) => {
         const next = new Set(ids);
         if (deleting) {
            next.add(id);
         } else {
            next.delete(id);
         }
         return next;
      });
   }
}
