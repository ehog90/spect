import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { SavedSearch, SavedSearchDraft } from '@app/types/search.type';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastService } from '@services/toast.service';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export type SaveSearchResult = {
   search: SavedSearch;
   /** False when an identical search was already saved; the existing one is returned untouched. */
   created: boolean;
};

@Injectable({
   providedIn: 'root',
})
export class SavedSearchDataService {
   private readonly http = inject(HttpClient);
   private readonly toastr = inject(ToastService);

   /** Most recently used first, then the newest saved. */
   public getSavedSearches(): Observable<SavedSearch[]> {
      return this.http
         .get<SavedSearch[]>('/api/saved-searches')
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   public saveSearch(draft: SavedSearchDraft): Observable<SaveSearchResult> {
      return this.http.post<SavedSearch>('/api/saved-searches', draft, { observe: 'response' }).pipe(
         map((response) => ({ search: response.body as SavedSearch, created: response.status === 201 })),
         defaultHttpErrorHandlingToastr(this.toastr),
      );
   }

   public deleteSavedSearch(id: string): Observable<void> {
      return this.http
         .delete<void>(`/api/saved-searches/${id}`)
         .pipe(defaultHttpErrorHandlingToastr(this.toastr));
   }

   /** Fire-and-forget bookkeeping that keeps the list ordered by recent use; a failure is not worth a toast. */
   public markUsed(id: string): Observable<void> {
      return this.http.post<void>(`/api/saved-searches/${id}/uses`, {});
   }
}
