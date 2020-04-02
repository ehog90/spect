import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { TypeaheadMatch } from 'ngx-bootstrap';
import { Observable } from 'rxjs';
import { map, mergeMap } from 'rxjs/operators';

import { IWatchedForum } from './../../../interfaces';
import { EssentialDataService } from './../../../services/data/essential-data.service';

@Component({
   selector: 'regor-forum-search-typeahead',
   templateUrl: './forum-search-typeahead.component.html',
   styleUrls: ['./forum-search-typeahead.component.scss']
})
export class ForumSearchTypeaheadComponent implements OnInit {
   public asyncSelected: string;
   public loading = false;
   public noResult = false;
   public keyword = '';
   @Input() public sizeClass: 'md' | 'lg' = 'lg';
   @Input() public placeholder = 'Fórum keresése';
   public forumDataSource: Observable<IWatchedForum[]>;
   @Output() public forumSelected = new EventEmitter<IWatchedForum>();
   @Input() public showDismissButton = false;
   @Output() public dismiss = new EventEmitter();

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor(private eds: EssentialDataService) {}

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public ngOnInit() {
      this.forumDataSource = new Observable((observer: any) => {
         observer.next(this.keyword);
      }).pipe(
         mergeMap(() => this.eds.getEssentialData()),
         map(ed =>
            ed.watchedForums.filter(
               x => x.name.toLocaleLowerCase().indexOf(this.keyword.toLocaleLowerCase()) > -1
            )
         )
      );
   }

   public typeaheadOnSelect(e: TypeaheadMatch): void {
      this.forumSelected.emit(e.item);
      this.keyword = null;
   }

   public changeTypeaheadLoading(loading: boolean): void {
      this.loading = loading;
      this.noResult = false;
   }

   public typeaheadNoResults(noResult: boolean): void {
      this.noResult = noResult;
   }
}
