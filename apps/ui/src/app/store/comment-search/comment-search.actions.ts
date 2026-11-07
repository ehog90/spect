export class SetCommentSearchLimit {
   static readonly type = '[CommentSearch] Set Limit';

   constructor(public readonly limit: number) {}
}
