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
   public showUserSearchTypeahead = false;
   public selectedUsers: IUser[] = [];
   public textsToSearch: ITExtToSearch[] = [{ text: '' }];
   Ł;
   public streamMonitor = createMonitor();
   public commentSearchSubscription: Subscription | null = null;
   public results: IComment[] | null = null;
   public contains: 'AND' | 'OR' = 'AND';
   public limit = 100;

   public get filteredDownToUsers() {
      return this.selectedUsers && this.selectedUsers.length > 0;
   }

   public get filteredDownToText() {
      return this.textsToSearch && this.textsToSearch.length > 0;
   }

   public get multipleTexts() {
      return this.textsToSearch.length > 1;
   }

   public get validForSearch() {
      return (this.textsToSearch.length > 0 || this.selectedUsers.length > 0) && this.allTextAreFilled;
   }

   public get rawTexts() {
      return this.textsToSearch.map(x => x.text);
   }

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
   constructor(private commentDataService: CommentDataService, private searchQueryService: SearchQueryService) {
      super();
   }

   ngOnInit() {
      const queryStringSubscription = this.searchQueryService.lastQuery.pipe(filter(x => !!x.searchString)).subscribe(v => {
         this.textsToSearch = [];
         this.textsToSearch.push({ text: v.searchString });
         this.search();
      });
      this.addSubscription(queryStringSubscription);
   }

   search() {
      this.results = [];
      maybe(this.commentSearchSubscription).do(s => s.unsubscribe());
      const searchSubscription = this.commentDataService
         .searchCommentsV2EventStream(this.selectedUsers.map(x => x.userId), this.textsToSearch.map(x => x.text), this.contains, this.limit)
         .pipe(monitor(this.streamMonitor))
         .subscribe(result => this.results.push(result));
      this.commentSearchSubscription = searchSubscription;
      this.addSubscription(searchSubscription);
   }

   clear() {}

   public onUserSearchDismiss() {
      this.showUserSearchTypeahead = false;
   }
   public requestUserSearch() {
      this.showUserSearchTypeahead = true;
   }
   public userSelected(user: IUser) {
      this.selectedUsers = uniqBy([...this.selectedUsers, user], u => u.userId);
      this.onUserSearchDismiss();
   }
   public removeUser(user: IUser) {
      this.selectedUsers = this.selectedUsers.filter(u => u.userId !== user.userId);
   }

   public addText() {
      if (this.canAddNewText) {
         this.textsToSearch.push({ text: '' });
      }
   }

   public removeText(index: number) {
      this.textsToSearch.splice(index, 1);
   }

   public textToDownward(entry: ITExtToSearch) {
      entry.text = entry.text.split('').join('\n');
   }

   public uppercase(entry: ITExtToSearch) {
      entry.text = entry.text.toLocaleUpperCase();
   }

   public lowercase(entry: ITExtToSearch) {
      entry.text = entry.text.toLocaleLowerCase();
   }
}
