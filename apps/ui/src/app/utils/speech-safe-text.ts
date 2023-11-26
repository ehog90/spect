import { stripHtml } from 'string-strip-html';
import { IComment, IUser } from '../interfaces';
import * as moment from 'moment';

export const convertToSpeechSafeText = (text: string) => {
   return stripHtml(text).result.replace(/(https?:\/\/[^\s]+)/g, 'Webes hivatkozás');
};

export const commentToSpeech = (comment: IComment, user: IUser) => {
   const author = user.customName
      ? `${user.customName} azaz ${user.lastKnownNames.displayName}`
      : user.lastKnownNames.displayName;

   const time = moment(new Date(comment.commentBody.time)).format('YYYY.MMM.DD HH:mm');
   const commentBody = convertToSpeechSafeText(comment?.commentBody?.message?.raw ?? 'Üres komment');

   return `${author} kommentje ekkor: ${time} -  ${commentBody}`;
};
