import type { LegacyMedia, Media } from '@app/types/media.type';
import type { Thread } from '@app/types/thread.type';
import type { VoteData } from '@app/types/vote.type';

export type Comment = {
   forumId: string;
   threadBody: CommentThread;
   unsavedMedia: LegacyMedia[];
   images: Media[] | null;
   commentBody: CommentBody;
   votesData: VoteData;
   /** Disqus id of the comment this one replies to. Sent with live comments; `null` or absent for root comments. */
   parentCommentId?: string | null;
   /** The places the geolocation step of spect-ai-pipeline found in the text; null or absent until it has analysed the comment. */
   geo?: CommentGeo | null;
};

/** The `geo` field of a comment: the places named in it, empty when it names none. */
export type CommentGeo = {
   at: string | null;
   places: CommentPlace[];
};

export type CommentPlace = {
   /** Name of the place as written in the comment. */
   label: string;
   /** Suggested zoom (3 country … 18 street). */
   zoom: number | null;
   /** The place only approximates a vague area or direction. */
   approximate: boolean;
   /** Where the geocoder put it; null when it did not find the place. */
   geocoded: { lat: number; lon: number; address: string | null } | null;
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

/**
 * The text part of `GET /api/comments/search-v2-sse` (`query`, URL-encoded JSON). Each node has exactly one key:
 * `contains` is case-insensitive containment, also inside a longer word (never a regular expression).
 */
export type CommentTextQuery =
   | { contains: string }
   | { not: CommentTextQuery }
   | { and: CommentTextQuery[] }
   | { or: CommentTextQuery[] };
