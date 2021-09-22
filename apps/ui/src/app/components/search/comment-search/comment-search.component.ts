import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IComment, IUser } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { CommentDataService } from '@services/data/comment-data.service';
import uniqBy from 'lodash/uniqBy';
import uniq from 'lodash/uniq';
import deburr from 'lodash/deburr';
import { Subscription } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { filter, map } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

import { ITextToSearch, IWatchedForum } from './../../../interfaces';

@Component({
   selector: 'regor-comment-search',
   templateUrl: './comment-search.component.html',
   styleUrls: ['./comment-search.component.scss'],
})
export class CommentSearchComponent extends Mixin(WithDispose) implements OnInit {
   // #region Properties (8)

   public commentSearchSubscription: Subscription | null = null;
   public contains: 'AND' | 'OR' = 'AND';
   public limit = 100;
   public results: IComment[] | null = null;
   public selectedForums: IWatchedForum[] = [];
   public selectedUsers: IUser[] = [];
   public streamMonitor = createMonitor();
   public textsToSearch: ITextToSearch[] = [{ text: '' }];

   // #endregion Properties (8)

   // #region Constructors (1)

   constructor(private commentDataService: CommentDataService, private activatedRoute: ActivatedRoute) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Accessors (9)

   public get allTextAreFilled() {
      if (this.soloTextBoxEmpty) {
         return true;
      }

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

   public get filteredDownToForums() {
      return this.selectedForums && this.selectedForums.length > 0;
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
      return this.textsToSearch.map((x) => x.text);
   }

   public get soloTextBoxEmpty() {
      if (this.textsToSearch.length === 1 && !this.textsToSearch[0].text) {
         return true;
      }
      return false;
   }

   public get validForSearch() {
      if (this.soloTextBoxEmpty) {
         return this.selectedUsers.length > 0 && this.allTextAreFilled;
      } else {
         return (this.textsToSearch.length > 0 || this.selectedUsers.length > 0) && this.allTextAreFilled;
      }
   }

   // #endregion Public Accessors (9)

   // #region Public Methods (12)

   public addText() {
      if (this.canAddNewText) {
         this.textsToSearch.push({ text: '' });
      }
   }

   public deburrTexts() {
      const original = this.textsToSearch.map((text) => text.text);
      const deburred = original.map((text) => deburr(text));
      const merged = uniq([...original, ...deburred]);
      this.textsToSearch = merged.map((text) => ({ text }));
   }

   public clear() {}

   public forumSelected(forum: IWatchedForum) {
      this.selectedForums = uniqBy([...this.selectedForums, forum], (x) => x.disqusID);
   }

   public lowercase(entry: ITextToSearch) {
      entry.text = entry.text.toLocaleLowerCase();
   }

   public ngOnInit() {
      this.activatedRoute.queryParamMap
         .pipe(
            map((x) => x.get('s')),
            filter((x) => !!x),
            this.addAsDisposable()
         )
         .subscribe((text) => {
            this.textsToSearch = [{ text }];
            this.search();
         });
   }

   public removeForum(forum: IWatchedForum) {
      this.selectedForums = this.selectedForums.filter((f) => f.disqusID !== forum.disqusID);
   }

   public removeText(index: number) {
      this.textsToSearch.splice(index, 1);
   }

   public removeUser(user: IUser) {
      this.selectedUsers = this.selectedUsers.filter((u) => u.userId !== user.userId);
   }

   public search() {
      this.results = [];
      this.commentSearchSubscription?.unsubscribe();
      const searchSubscription = this.commentDataService
         .searchCommentsV2EventStream(
            this.selectedUsers.map((x) => x.userId),
            this.selectedForums.map((x) => x.disqusID),
            this.textsToSearch.map((x) => x.text),
            this.contains,
            this.limit
         )
         .pipe(monitor(this.streamMonitor), this.addAsDisposable())
         .subscribe((result) => this.results?.push(result));
      this.commentSearchSubscription = searchSubscription;
   }

   public textToDownward(entry: ITextToSearch) {
      entry.text = entry.text.split('').join('\n');
   }

   public uppercase(entry: ITextToSearch) {
      entry.text = entry.text.toLocaleUpperCase();
   }

   public userSelected(user: IUser) {
      this.selectedUsers = uniqBy([...this.selectedUsers, user], (x) => x.userId);
   }

   // #endregion Public Methods (12)
}
