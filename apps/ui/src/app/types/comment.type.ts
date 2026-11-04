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

export type ChronologyView = {
   thread: Thread;
   chronology: CommentChronology[];
};
