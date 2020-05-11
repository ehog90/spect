import { Injectable } from '@angular/core';
import { ISearchCriteria } from '@app/interfaces';
import { ReplaySubject } from 'rxjs';

@Injectable({
   providedIn: 'root',
})
export class SearchQueryService {
   public readonly lastQuery = new ReplaySubject<ISearchCriteria | null>(1);
   constructor() {}
}
