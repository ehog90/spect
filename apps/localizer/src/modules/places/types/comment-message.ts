/** The fields the localizer reads from a message of the `comments` topic. */
export type CommentMessage = {
  forumId?: string;
  commentBody?: {
    disqusId?: string;
    message?: { raw?: string | null } | null;
  } | null;
};
