import { Comment } from '@app/types/comment.type';

export function commentKey(comment: Comment): string {
   return comment.commentBody.disqusId;
}

export function prependUniqueComment(
   comments: Comment[],
   comment: Comment,
   maxLength?: number,
): Comment[] {
   if (comments.some((existing) => commentKey(existing) === commentKey(comment))) {
      return comments;
   }
   const result = [comment, ...comments];
   return maxLength === undefined ? result : result.slice(0, maxLength);
}

export function appendUniqueComment(comments: Comment[], comment: Comment): Comment[] {
   if (comments.some((existing) => commentKey(existing) === commentKey(comment))) {
      return comments;
   }
   return [...comments, comment];
}
