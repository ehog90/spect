import { LegacyMedia, Media } from '@app/types/media.type';
import { Thread } from '@app/types/thread.type';
import { VoteData } from '@app/types/vote.type';

export type Comment = {
   forumId: string;
   threadBody: CommentThread;
   unsavedMedia: LegacyMedia[];
   images: Media[] | null;
   commentBody: CommentBody;
   votesData: VoteData;
   /** Disqus id of the comment this one replies to. Sent with live comments; `null` or absent for root comments. */
   parentCommentId?: string | null;
   /** Paging cursor of the last-by-user stream: pass it as `before` to continue after this comment. */
   before?: string;
};

export type CommentThread = {
   threadId: string;
   name: string;
   link: string;
   created: Date;
   slug: string;
};

export type SavedCommentWithSimilarity = {
   similarity: number;
} & Comment;

export type Author = {
   userName: string;
   displayName: string;
   userId: string;
};

export type CommentBody = {
   disqusId: string;
   author: Author;
   message: {
      raw: string;
      formatted: string;
      hash: string;
   };
   time: Date;
};

export type CommentWithPastes = {
   originalComment: Comment;
   similarComments: SavedCommentWithSimilarity[];
};

export type CommentChronology = {
   comment: Comment;
   children: CommentChronology[];
   level: number;
};

/** Direction a list of sibling comments is sorted in by time: oldest first or newest first. */
export type SiblingOrder = 'asc' | 'desc';

export type ChronologyView = {
   thread: Thread;
   chronology: CommentChronology[];
   /** Opaque cursor for the next page of root comments; `null` on the last page. */
   nextCursor: string | null;
};

/** A comment flattened from the reply tree into a renderable row. */
export type ChronologyRow = {
   key: string;
   comment: Comment;
   depth: number;
   /** For each ancestor level 1..depth-1: whether that ancestor has later siblings, so its connector line continues. */
   trail: boolean[];
   /** Whether this is the last reply of its parent. */
   isLast: boolean;
   /** Number of replies below this comment, at any depth. */
   replyCount: number;
};
