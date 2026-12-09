import { Comment, CommentThread } from '@app/types/comment.type';

const DISQUS_BASE_URL = 'https://disqus.com/home/discussion/';
const DEREFERER_BASE_URL = 'https://dereferer.me/?';

export function getDiscussionUrlWithCommentAnchor(savedComment: Comment): string {
   // disqus portals are broken, disabling this for now!
   // if (savedComment.threadBody.slug) {
   //    return getDiscussionUrlFromComment(savedComment) + `/#comment-${savedComment.commentBody.disqusId}`;
   // }
   const { threadBody, commentBody } = savedComment;
   return `${threadBody.link}#comment-${commentBody.disqusId}`;
}

export function getDiscussionUrlFromComment(savedComment: Comment): string {
   const { threadBody, forumId, commentBody } = savedComment;
   return threadBody.slug
      ? `${DISQUS_BASE_URL}${forumId}/${threadBody.slug}`
      : `${threadBody.link}#comment-${commentBody.disqusId}`;
}

export function getDiscussionUrl(forumId: string, slug: string): string {
   return `${DISQUS_BASE_URL}${forumId}/${slug}`;
}

export function getThreadUrl(threadBody: CommentThread, forumId: string): string {
   return `${DISQUS_BASE_URL}${forumId}/${threadBody.slug}`;
}

export function dereferLink(link: string): string {
   return `${DEREFERER_BASE_URL}${encodeURIComponent(link)}`;
}
