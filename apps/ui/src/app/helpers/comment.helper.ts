import { IComment } from '@app/interfaces';

export function commentKey(comment: IComment): string {
   return comment.commentBody.disqusId;
}

export function prependUniqueComment(
   comments: IComment[],
   comment: IComment,
   maxLength?: number,
): IComment[] {
   if (comments.some((existing) => commentKey(existing) === commentKey(comment))) {
      return comments;
   }
   const result = [comment, ...comments];
   return maxLength === undefined ? result : result.slice(0, maxLength);
}

export function appendUniqueComment(comments: IComment[], comment: IComment): IComment[] {
   if (comments.some((existing) => commentKey(existing) === commentKey(comment))) {
      return comments;
   }
   return [...comments, comment];
}
