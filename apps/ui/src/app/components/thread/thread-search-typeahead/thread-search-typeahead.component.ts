import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { IThread } from '@app/interfaces';
import { ThreadDataService } from '@services/data/thread-data.service';
import { TypeaheadMatch } from 'ngx-bootstrap/typeahead';
import { Observable } from 'rxjs';

@Component({
   selector: 'regor-thread-search-typeahead',
   templateUrl: './thread-search-typeahead.component.html',
   styleUrls: ['./thread-search-typeahead.component.scss'],
})
export class ThreadSearchTypeaheadComponent implements OnInit {
   // #region Properties (3)

   @Input() public placeholder = 'Thread keresése';
   @Input() public limit = 10;
   public searchString = '';
   @Output() public threadSelected = new EventEmitter<IThread>();

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(private threadDataService: ThreadDataService) {}

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public ngOnInit() {}

   public onTyping(searchString: string): Observable<IThread[]> {
      return this.threadDataService.searchThread(searchString, this.limit);
   }

   public typeaheadOnSelect(e: TypeaheadMatch): void {
      this.threadSelected.emit(e.item);
      this.searchString = '';
   }

   // #endregion Public Methods (3)
}
