import { stripHtml } from 'string-strip-html';
import { Comment } from '@app/types/comment.type';
import { User } from '@app/types/user.type';
import { format } from 'date-fns/format';

export const convertToSpeechSafeText = (text: string) => {
   return stripHtml(text).result.replace(/(https?:\/\/[^\s]+)/g, 'Webes hivatkozás');
};

export const commentToSpeech = (
   comment: Comment,
   user: User,
   spellCommenterName: boolean,
   spellCommentTime: boolean,
) => {
   const author = user.customName
      ? `${user.customName} azaz ${user.lastKnownNames.displayName}`
      : user.lastKnownNames.displayName;

   const time = format(new Date(comment.commentBody.time), 'yyyy.MMM.dd HH:mm');
   const commentBody = convertToSpeechSafeText(comment?.commentBody?.message?.raw ?? 'Üres komment');

   if (spellCommenterName && spellCommentTime) {
      return `${author} kommentje ekkor: ${time} -  ${commentBody}`;
   } else if (!spellCommenterName && spellCommentTime) {
      return `ekkor: ${time} -  ${commentBody}`;
   } else if (spellCommenterName && !spellCommentTime) {
      return `${author} kommentje -  ${commentBody}`;
   } else {
      return commentBody;
   }
};
