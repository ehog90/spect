import {Injectable} from '@angular/core';
import {IComment} from '../interfaces';

@Injectable({
  providedIn: 'root'
})
export class StringService {

  constructor() {
  }

  public getDiscussionUrl(savedComment: IComment): string {
    if (savedComment.threadBody.slug) {
      return `https://disqus.com/home/discussion/${savedComment.forumId}/` +
        `${savedComment.threadBody.slug}/#comment-${savedComment.commentBody.disqusId}`;
    }
    return savedComment.threadBody.link + `#comment-${savedComment.commentBody.disqusId}`;
  }
}
