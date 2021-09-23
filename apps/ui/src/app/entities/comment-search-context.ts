/* eslint-disable @typescript-eslint/member-ordering */
import deburr from 'lodash/deburr';
import uniq from 'lodash/uniq';

export type TextSearchLogicalOperator = 'AND' | 'OR';

export interface ICommentSearchContext {
   // #region Properties (4)

   forumIds: string[];
   logicalOperator: TextSearchLogicalOperator;
   texts: string[];
   userIds: string[];

   // #endregion Properties (4)
}

export class CommentSearchContext implements ICommentSearchContext {
   // #region Properties (4)

   public forumIds: string[] = [];
   public logicalOperator: TextSearchLogicalOperator = 'AND';
   public texts: string[] = [];
   public userIds: string[] = [''];

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor(context: ICommentSearchContext) {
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

   // #region Public Static Methods (1)

   public static create() {
      return new CommentSearchContext({
         forumIds: [],
         userIds: [],
         texts: [''],
         logicalOperator: 'AND',
      });
   }

   // #endregion Public Static Methods (1)

   // #region Public Methods (10)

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
   }

   public lowercase(index: number) {
      if (this.texts[index]) {
         this.texts[index] = this.texts[index].toLocaleLowerCase();
      }
   }

   public removeForum(index: number) {
      if (this.forumIds[index]) {
         this.forumIds.splice(index, 1);
      }
   }

   public removeText(index: number) {
      if (this.texts[index]) {
         this.texts.splice(index, 1);
      }
   }

   public removeUser(index: number) {
      if (this.userIds[index]) {
         this.userIds.splice(index, 1);
      }
   }

   public textToDownward(index: number) {
      if (this.texts[index]) {
         this.texts[index] = this.texts[index].split('').join('\n');
      }
   }

   public uppercase(index: number) {
      if (this.texts[index]) {
         this.texts[index] = this.texts[index].toLocaleUpperCase();
      }
   }

   // #endregion Public Methods (10)
}
