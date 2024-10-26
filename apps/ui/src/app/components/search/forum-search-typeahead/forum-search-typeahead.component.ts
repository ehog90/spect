import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import deburr from 'lodash/deburr';
import { TypeaheadMatch, TypeaheadModule } from 'ngx-bootstrap/typeahead';
import { Observable } from 'rxjs';
import { map, mergeMap } from 'rxjs/operators';

import { IWatchedForum } from './../../../interfaces';
import { EssentialDataService } from './../../../services/data/essential-data.service';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { FormsModule } from '@angular/forms';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';

@Component({
   selector: 'regor-forum-search-typeahead',
   templateUrl: './forum-search-typeahead.component.html',
   styleUrls: ['./forum-search-typeahead.component.scss'],
   standalone: true,
   imports: [FaIconComponent, FormsModule, TypeaheadModule, ForumGlyphComponent],
})
export class ForumSearchTypeaheadComponent implements OnInit {
   private eds = inject(EssentialDataService);

   // #region Properties (10)

   public asyncSelected: string;
   @Output() public dismiss = new EventEmitter();
   public forumDataSource: Observable<IWatchedForum[]>;
   @Output() public forumSelected = new EventEmitter<IWatchedForum>();
   @Output() public allForumSelected = new EventEmitter();
   public keyword = '';
   public loading = false;
   public noResult = false;
   @Input() public placeholder = 'Fórum keresése';
   @Input() public showDismissButton = false;
   @Input() public showAllForumsButton = false;
   @Input() public sizeClass: 'md' | 'lg' = 'lg';

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (10)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get deburredKeyword(): string {
      return deburr(this.keyword.toLocaleLowerCase());
   }

   // #endregion Public Accessors (1)

   // #region Public Methods (4)

   public changeTypeaheadLoading(loading: boolean): void {
      this.loading = loading;
      this.noResult = false;
   }

   public ngOnInit() {
      this.forumDataSource = new Observable((observer: any) => {
         observer.next(this.keyword);
      }).pipe(
         mergeMap(() => this.eds.getEssentialData()),
         map((ed) => ed.watchedForums.filter((x) => this.filterForum(x, this.deburredKeyword))),
      );
   }

   public typeaheadNoResults(noResult: boolean): void {
      this.noResult = noResult;
   }

   public typeaheadOnSelect(e: TypeaheadMatch): void {
      this.forumSelected.emit(e.item);
      this.keyword = '';
   }

   // #endregion Public Methods (4)

   // #region Private Methods (1)

   private filterForum(forum: IWatchedForum, keyword: string) {
      return deburr(forum.name.toLocaleLowerCase()).indexOf(keyword) > -1;
   }

   // #endregion Private Methods (1)
}
