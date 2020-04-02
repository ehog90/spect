import { Component, OnInit } from '@angular/core';
import { IComment, IUser } from '@app/interfaces';
import { ObservableComponent } from '@components-base/observable.component';
import { maybe } from '@maybe/maybe';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { CommentDataService } from '@services/data/comment-data.service';
import { SearchQueryService } from '@services/search-query.service';
import { uniqBy } from 'lodash';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';

import { ITExtToSearch } from './../../../interfaces';

@Component({
   selector: 'regor-comment-search',
   templateUrl: './comment-search.component.html',
   styleUrls: ['./comment-search.component.scss']
})
export class CommentSearchComponent extends ObservableComponent implements OnInit {
   // #region Properties (9)

   public commentSearchSubscription: Subscription | null = null;
   public contains: 'AND' | 'OR' = 'AND';
   public limit = 100;
   public results: IComment[] | null = null;
   public selectedUsers: IUser[] = [];
   public showUserSearchTypeahead = false;
   public streamMonitor = createMonitor();
   public textsToSearch: ITExtToSearch[] = [{ text: '' }];
   public Ł;

   // #endregion Properties (9)

   // #region Constructors (1)

   constructor(
      private commentDataService: CommentDataService,
      private searchQueryService: SearchQueryService
   ) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Accessors (7)

   public get allTextAreFilled() {
      for (const text of this.textsToSearch) {
         if (!text.text) {
            return false;
         }
      }
      return true;
   }

   public get canAddNewText() {
      return this.textsToSearch.length === 0 || this.textsToSearch[this.textsToSearch.length - 1].text !== '';
   }

   public get filteredDownToText() {
      return this.textsToSearch && this.textsToSearch.length > 0;
   }

   public get filteredDownToUsers() {
      return this.selectedUsers && this.selectedUsers.length > 0;
   }

   public get multipleTexts() {
      return this.textsToSearch.length > 1;
   }

   public get rawTexts() {
      return this.textsToSearch.map(x => x.text);
   }

   public get validForSearch() {
      return (this.textsToSearch.length > 0 || this.selectedUsers.length > 0) && this.allTextAreFilled;
   }

   // #endregion Public Accessors (7)

   // #region Public Methods (12)

   public addText() {
      if (this.canAddNewText) {
         this.textsToSearch.push({ text: '' });
      }
   }

   public clear() {}

   public lowercase(entry: ITExtToSearch) {
      entry.text = entry.text.toLocaleLowerCase();
   }

   public ngOnInit() {
      const queryStringSubscription = this.searchQueryService.lastQuery
         .pipe(filter(x => !!x.searchString))
         .subscribe(v => {
            this.textsToSearch = [];
            this.textsToSearch.push({ text: v.searchString });
            this.search();
         });
      this.addSubscription(queryStringSubscription);
   }

   public onUserSearchDismiss() {
      this.showUserSearchTypeahead = false;
   }

   public removeText(index: number) {
      this.textsToSearch.splice(index, 1);
   }

   public removeUser(user: IUser) {
      this.selectedUsers = this.selectedUsers.filter(u => u.userId !== user.userId);
   }

   public requestUserSearch() {
      this.showUserSearchTypeahead = true;
   }

   public search() {
      this.results = [];
      maybe(this.commentSearchSubscription).do(s => s.unsubscribe());
      const searchSubscription = this.commentDataService
         .searchCommentsV2EventStream(
            this.selectedUsers.map(x => x.userId),
            this.textsToSearch.map(x => x.text),
            this.contains,
            this.limit
         )
         .pipe(monitor(this.streamMonitor))
         .subscribe(result => this.results.push(result));
      this.commentSearchSubscription = searchSubscription;
      this.addSubscription(searchSubscription);
   }

   public textToDownward(entry: ITExtToSearch) {
      entry.text = entry.text.split('').join('\n');
   }

   public uppercase(entry: ITExtToSearch) {
      entry.text = entry.text.toLocaleUpperCase();
   }

   public userSelected(user: IUser) {
      this.selectedUsers = uniqBy([...this.selectedUsers, user], u => u.userId);
      this.onUserSearchDismiss();
   }

   // #endregion Public Methods (12)
}
