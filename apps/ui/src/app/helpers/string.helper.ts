import { IComment, ICommentThread } from '@app/interfaces';

export function getDiscussionUrlWithCommentAnchor(savedComment: IComment): string {
   // disqus portals are broken, disabling this for now!
   // if (savedComment.threadBody.slug) {
   //    return getDiscussionUrlFromComment(savedComment) + `/#comment-${savedComment.commentBody.disqusId}`;
   // }
   return savedComment.threadBody.link + `#comment-${savedComment.commentBody.disqusId}`;
}

export function getDiscussionUrlFromComment(savedComment: IComment): string {
   if (savedComment.threadBody.slug) {
      return (
         `https://disqus.com/home/discussion/${savedComment.forumId}/` + `${savedComment.threadBody.slug}`
      );
   }
   return savedComment.threadBody.link + `#comment-${savedComment.commentBody.disqusId}`;
}

export function getDiscussionUrl(forumId: string, slug: string): string {
   return `https://disqus.com/home/discussion/${forumId}/` + `${slug}`;
}

export function getThreadUrl(threadBody: ICommentThread, forumId: string): string {
   return `https://disqus.com/home/discussion/${forumId}/` + `${threadBody.slug}`;
}

export function dereferLink(link: string): string {
   return `https://dereferer.me/?${encodeURIComponent(link)}`;
}
