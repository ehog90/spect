import { Injectable } from '@angular/core';

import { IComment, ICommentThread } from '../interfaces';

@Injectable({
  providedIn: 'root'
})
export class StringService {
  // #region Constructors (1)

  constructor() {}

  // #endregion Constructors (1)

  // #region Public Methods (2)

  public getDiscussionUrl(savedComment: IComment): string {
    if (savedComment.threadBody.slug) {
      return (
        `https://disqus.com/home/discussion/${savedComment.forumId}/` +
        `${savedComment.threadBody.slug}/#comment-${
          savedComment.commentBody.disqusId
        }`
      );
    }
    return (
      savedComment.threadBody.link +
      `#comment-${savedComment.commentBody.disqusId}`
    );
  }

  public getThreadUrl(threadBody: ICommentThread, forumId: string): string {
    return (
      `https://disqus.com/home/discussion/${forumId}/` + `${threadBody.slug}`
    );
  }

  // #endregion Public Methods (2)
}
