/* eslint-disable @typescript-eslint/member-ordering */
import deburr from 'lodash/deburr';
import uniq from 'lodash/uniq';
import { encode, decode } from '@frsource/base64';

export type TextSearchLogicalOperator = 'AND' | 'OR';
// eslint-disable-next-line @typescript-eslint/naming-convention

export interface ICommentSearchContext {
   // #region Properties (6)

   f: string[];
   l: number;
   op: TextSearchLogicalOperator;
   o: number;
   t: string[];
   u: string[];

   // #endregion Properties (6)
}

export class CommentSearchContext implements ICommentSearchContext {
   // #region Properties (6)

   public f: string[] = [];
   public l = 100;
   public op: TextSearchLogicalOperator = 'AND';
   public o = 0;
   public t: string[] = [];
   public u: string[] = [''];

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor(context: ICommentSearchContext) {
      this.op = context.op;
      this.o = context.o;
      this.f = context.f;
      this.u = context.u;
      this.t = context.t;
      this.u = context.u;
   }

   // #endregion Constructors (1)

   // #region Public Accessors (8)

   public get canAddNewText() {
      return this.t.length === 0 || this.t[this.t.length - 1] !== '';
   }

   public get filteredDownToForums() {
      return this.f?.length > 0;
   }

   public get filteredDownToText() {
      return this.t?.length > 0;
   }

   public get filteredDownToUsers() {
      return this.u?.length > 0;
   }

   public get isAllTextFilled() {
      if (this.soloTextEmpty) {
         return true;
      }

      for (const text of this.t) {
         if (!text) {
            return false;
         }
      }
      return true;
   }

   public get multipleTexts() {
      return this.t?.length > 1;
   }

   public get soloTextEmpty() {
      return this.t?.length === 1 && !this.t[0];
   }

   public get validForSearch() {
      if (this.soloTextEmpty) {
         return this.u.length > 0 && this.isAllTextFilled;
      } else {
         return (this.t.length > 0 || this.u.length > 0) && this.isAllTextFilled;
      }
   }

   // #endregion Public Accessors (8)

   // #region Public Static Methods (3)

   public static create() {
      return new CommentSearchContext({
         o: 0,
         l: 100,
         f: [],
         u: [],
         t: [''],
         op: 'AND',
      });
   }

   public static createSimple(searchString: string) {
      return new CommentSearchContext({
         o: 0,
         l: 100,
         f: [],
         u: [],
         t: [searchString],
         op: 'AND',
      });
   }

   public static fromBase64(base64string: string): CommentSearchContext {
      const obj = JSON.parse(decode(base64string)) as ICommentSearchContext;
      return new CommentSearchContext(obj);
   }

   // #endregion Public Static Methods (3)

   // #region Public Methods (13)

   public addForum(forumId: string) {
      this.f = uniq([...this.f, forumId]);
   }

   public addText() {
      if (this.canAddNewText) {
         this.t.push('');
      }
   }

   public addUser(userId: string) {
      this.u = uniq([...this.u, userId]);
   }

   public deburrTexts() {
      const original = this.t;
      const deburred = original.map((text) => deburr(text));
      this.t = uniq([...original, ...deburred]);
      this.op = 'OR';
   }

   public insertText(text: string) {
      this.t = uniq([...this.t.filter((t) => !!t), text]);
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

   public removeText(index: number) {
      if (index < this.t.length) {
         this.t.splice(index, 1);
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

   public toSimpleObject(): ICommentSearchContext {
      return {
         f: this.f,
         u: this.u,
         t: this.t,
         op: this.op,
         l: this.l,
         o: this.o,
      };
   }

   public uppercase(index: number) {
      if (this.t[index]) {
         this.t[index] = this.t[index].toLocaleUpperCase();
      }
   }

   // #endregion Public Methods (13)
}
