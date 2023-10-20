/* eslint-disable @typescript-eslint/member-ordering */
import deburr from 'lodash/deburr';
import uniq from 'lodash/uniq';
import { encode, decode } from '@frsource/base64';

export type TextSearchLogicalOperator = 'AND' | 'OR';
// eslint-disable-next-line @typescript-eslint/naming-convention

export interface ICommentSearchContext {
   // #region Properties (6)

   forumIds: string[];
   limit: number;
   logicalOperator: TextSearchLogicalOperator;
   offset: number;
   texts: string[];
   userIds: string[];

   // #endregion Properties (6)
}

export class CommentSearchContext implements ICommentSearchContext {
   // #region Properties (6)

   public forumIds: string[] = [];
   public limit = 100;
   public logicalOperator: TextSearchLogicalOperator = 'AND';
   public offset = 0;
   public texts: string[] = [];
   public userIds: string[] = [''];

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor(context: ICommentSearchContext) {
      this.limit = context.limit;
      this.offset = context.offset;
      this.forumIds = context.forumIds;
      this.userIds = context.userIds;
      this.texts = context.texts;
      this.logicalOperator = context.logicalOperator;
   }

   // #endregion Constructors (1)

   // #region Public Accessors (8)

   public get canAddNewText() {
      return this.texts.length === 0 || this.texts[this.texts.length - 1] !== '';
   }

   public get filteredDownToForums() {
      return this.forumIds?.length > 0;
   }

   public get filteredDownToText() {
      return this.texts?.length > 0;
   }

   public get filteredDownToUsers() {
      return this.userIds?.length > 0;
   }

   public get isAllTextFilled() {
      if (this.soloTextEmpty) {
         return true;
      }

      for (const text of this.texts) {
         if (!text) {
            return false;
         }
      }
      return true;
   }

   public get multipleTexts() {
      return this.texts?.length > 1;
   }

   public get soloTextEmpty() {
      return this.texts?.length === 1 && !this.texts[0];
   }

   public get validForSearch() {
      if (this.soloTextEmpty) {
         return this.userIds.length > 0 && this.isAllTextFilled;
      } else {
         return (this.texts.length > 0 || this.userIds.length > 0) && this.isAllTextFilled;
      }
   }

   // #endregion Public Accessors (8)

   // #region Public Static Methods (3)

   public static create() {
      return new CommentSearchContext({
         offset: 0,
         limit: 100,
         forumIds: [],
         userIds: [],
         texts: [''],
         logicalOperator: 'AND',
      });
   }

   public static createSimple(searchString: string) {
      return new CommentSearchContext({
         offset: 0,
         limit: 100,
         forumIds: [],
         userIds: [],
         texts: [searchString],
         logicalOperator: 'AND',
      });
   }

   public static fromBase64(base64string: string): CommentSearchContext {
      const obj = JSON.parse(decode(base64string)) as ICommentSearchContext;
      return new CommentSearchContext(obj);
   }

   // #endregion Public Static Methods (3)

   // #region Public Methods (13)

   public addForum(forumId: string) {
      this.forumIds = uniq([...this.forumIds, forumId]);
   }

   public addText() {
      if (this.canAddNewText) {
         this.texts.push('');
      }
   }

   public addUser(userId: string) {
      this.userIds = uniq([...this.userIds, userId]);
   }

   public deburrTexts() {
      const original = this.texts;
      const deburred = original.map((text) => deburr(text));
      this.texts = uniq([...original, ...deburred]);
      this.logicalOperator = 'OR';
   }

   public insertText(text: string) {
      this.texts = uniq([...this.texts.filter((t) => !!t), text]);
   }

   public lowercase(index: number) {
      if (index < this.texts.length) {
         this.texts[index] = this.texts[index].toLocaleLowerCase();
      }
   }

   public removeForum(index: number) {
      if (index < this.forumIds.length) {
         this.forumIds.splice(index, 1);
      }
   }

   public removeText(index: number) {
      if (index < this.texts.length) {
         this.texts.splice(index, 1);
      }
   }

   public removeUser(index: number) {
      if (index < this.userIds.length) {
         this.userIds.splice(index, 1);
      }
   }

   public textToDownward(index: number) {
      if (index < this.texts.length) {
         this.texts[index] = this.texts[index].split('').join('\n');
      }
   }

   public toBase64(): string {
      return encode(JSON.stringify(this.toSimpleObject()));
   }

   public toSimpleObject(): ICommentSearchContext {
      return {
         forumIds: this.forumIds,
         userIds: this.userIds,
         texts: this.texts,
         logicalOperator: this.logicalOperator,
         limit: this.limit,
         offset: this.offset,
      };
   }

   public uppercase(index: number) {
      if (this.texts[index]) {
         this.texts[index] = this.texts[index].toLocaleUpperCase();
      }
   }

   // #endregion Public Methods (13)
}
