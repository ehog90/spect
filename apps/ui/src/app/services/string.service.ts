import {Injectable} from '@angular/core';
import {ISavedComment} from '../interfaces';

@Injectable({
  providedIn: 'root'
})
export class StringService {

  constructor() {
  }

  public getDiscussionUrl(savedComment: ISavedComment): string {
    if (savedComment.threadBody.slug) {
      return `https://disqus.com/home/discussion/${savedComment.forumId}/` +
        `${savedComment.threadBody.slug}/#comment-${savedComment.commentBody.disqusId}`;
    }
    return savedComment.threadBody.link + `#comment-${savedComment.commentBody.disqusId}`;
  }
}
