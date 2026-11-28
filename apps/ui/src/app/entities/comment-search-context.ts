/* eslint-disable @typescript-eslint/member-ordering */
import { deburr, uniq } from '@helpers/array-utils';
import { encode, decode } from '@frsource/base64';
import type { CommentTextQuery } from '@app/types/comment.type';
import type { SavedSearchQuery } from '@app/types/search.type';
import { asSimpleQuery, positiveTexts, simpleQuery } from '@helpers/comment-query.helper';

/** Comments requested per page; the search loads the next page as the results are scrolled. */
export const COMMENT_SEARCH_PAGE_SIZE = 50;

export type TextSearchLogicalOperator = 'AND' | 'OR';

export type CommentSearchContextData = {
   // #region Properties (6)

   f: string[];
   l: number;
   op: TextSearchLogicalOperator;
   o: number;
   t: string[];
   u: string[];
   /** A compound text query (with `not` or nesting) that does not fit the textbox; when set, `t` and `op` are unused. */
   q?: CommentTextQuery | null;

   // #endregion Properties (6)
};

export class CommentSearchContext implements CommentSearchContextData {
   // #region Properties (6)

   public f: string[] = [];
   public l = COMMENT_SEARCH_PAGE_SIZE;
   public op: TextSearchLogicalOperator = 'AND';
   public o = 0;
   public t: string[] = [];
   public u: string[] = [''];
   public q: CommentTextQuery | null = null;

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor(context: CommentSearchContextData) {
      this.op = context.op;
      this.o = context.o;
      this.f = context.f;
      this.u = context.u;
      this.t = context.t;
      this.l = context.l;
      this.q = context.q ?? null;
      // The textbox holds one keyword; older links and saved searches with several become a compound query.
      this.setQuery(this.textQuery());
   }

   // #endregion Constructors (1)

   // #region Public Accessors (8)

   public get filteredDownToForums() {
      return this.f?.length > 0;
   }

   public get filteredDownToText() {
      return this.t?.length > 0;
   }

   public get filteredDownToUsers() {
      return this.u?.length > 0;
   }

   /** The text query does not fit the textbox, so it is shown as a summary and edited in the modal. */
   public get isCompound() {
      return this.q !== null;
   }

   /**
    * Any search may run, even one without criteria (the newest comments of all forums); only a query of exclusions
    * only needs a user or a forum.
    */
   public get validForSearch() {
      const query = this.textQuery();
      return !query || positiveTexts(query).length > 0 || this.u.length > 0 || this.f.length > 0;
   }

   /** Saved searches store keywords with one operator, so only such a query can be saved. */
   public get saveable() {
      return this.validForSearch && (!this.q || asSimpleQuery(this.q) !== null);
   }

   // #endregion Public Accessors (8)

   // #region Public Static Methods (4)

   public static create() {
      return new CommentSearchContext({
         o: 0,
         l: COMMENT_SEARCH_PAGE_SIZE,
         f: [],
         u: [],
         t: [''],
         op: 'AND',
      });
   }

   public static createSimple(searchString: string) {
      return new CommentSearchContext({
         o: 0,
         l: COMMENT_SEARCH_PAGE_SIZE,
         f: [],
         u: [],
         t: [searchString],
         op: 'AND',
      });
   }

   /** A search with a text query: simple queries go to the textbox, compound ones are kept as they are. */
   public static fromQuery(
      query: CommentTextQuery | null,
      userIds: string[],
      forumIds: string[],
      limit = COMMENT_SEARCH_PAGE_SIZE,
   ): CommentSearchContext {
      const context = new CommentSearchContext({
         o: 0,
         l: limit,
         f: [...forumIds],
         u: [...userIds],
         t: [],
         op: 'AND',
      });
      context.setQuery(query);
      return context;
   }

   public static fromBase64(base64string: string): CommentSearchContext {
      const obj = JSON.parse(decode(base64string)) as CommentSearchContextData;
      return new CommentSearchContext(obj);
   }

   public static fromSavedQuery(query: SavedSearchQuery): CommentSearchContext {
      return new CommentSearchContext({
         o: 0,
         l: COMMENT_SEARCH_PAGE_SIZE,
         f: [...query.forumIds],
         u: [...query.userIds],
         t: [...query.texts],
         op: query.op,
      });
   }

   // #endregion Public Static Methods (4)

   // #region Public Methods (14)

   public addForum(forumId: string) {
      this.f = uniq([...this.f, forumId]);
   }

   public addUser(userId: string) {
      this.u = uniq([...this.u, userId]);
   }

   public clearText() {
      this.t = [''];
   }

   /** The keyword with and without accents, either of them (a compound query when they differ). */
   public deburrTexts() {
      const original = this.t.filter((text) => text.trim());
      this.setQuery(simpleQuery(uniq([...original, ...original.map((text) => deburr(text))]), 'OR'));
   }

   /** Replaces the text part: a single keyword goes to the textbox, any other query is kept as a compound one. */
   public setQuery(query: CommentTextQuery | null) {
      if (!query) {
         this.q = null;
         this.t = [''];
         this.op = 'AND';
      } else if ('contains' in query) {
         this.q = null;
         this.t = [query.contains];
         this.op = 'AND';
      } else {
         this.q = query;
         this.t = [''];
      }
   }

   /** The `query` sent to the server: the compound query, or the textbox keywords; `null` without texts. */
   public textQuery(): CommentTextQuery | null {
      return this.q ?? simpleQuery(this.t, this.op);
   }

   /** Adds a keyword; next to an existing one, the comment has to contain both (a compound query). */
   public insertText(text: string) {
      this.setQuery(simpleQuery(uniq([...this.t.filter((t) => !!t), text]), 'AND'));
   }

   public lowercase(index: number) {
      if (index < this.t.length) {
         this.t[index] = this.t[index].toLocaleLowerCase();
      }
   }

   public removeForum(index: number) {
      if (index < this.f.length) {
         this.f.splice(index, 1);
      }
   }

   public removeUser(index: number) {
      if (index < this.u.length) {
         this.u.splice(index, 1);
      }
   }

   public textToDownward(index: number) {
      if (index < this.t.length) {
         this.t[index] = this.t[index].split('').join('\n');
      }
   }

   public toBase64(): string {
      return encode(JSON.stringify(this.toSimpleObject()));
   }

   /** The saveable part of the search, without blank entries. */
   public toSavedQuery(): SavedSearchQuery {
      const simple = asSimpleQuery(this.textQuery());
      return {
         texts: uniq(simple?.texts ?? []),
         userIds: uniq(this.u.filter(Boolean)),
         forumIds: uniq(this.f.filter(Boolean)),
         op: simple?.op ?? 'AND',
      };
   }

   public toSimpleObject(): CommentSearchContextData {
      return {
         f: this.f,
         u: this.u,
         t: this.t,
         op: this.op,
         l: this.l,
         o: this.o,
         ...(this.q ? { q: this.q } : {}),
      };
   }

   public uppercase(index: number) {
      if (this.t[index]) {
         this.t[index] = this.t[index].toLocaleUpperCase();
      }
   }

   // #endregion Public Methods (14)
}
