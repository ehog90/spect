import { Comment } from '@app/types/comment.type';
import { Vote } from '@app/types/vote.type';

export type EventType = 'comment' | 'vote';

export type LiveCommentEvent = {
   type: EventType;
   event: Comment | Vote;
};

/** A live event narrowed to the thread being watched. */
export type ThreadLiveItem = { kind: 'comment'; comment: Comment } | { kind: 'vote'; vote: Vote };

export type TickEvent = {
   readonly eventType: 'COMMENT' | 'TYPING' | 'VOTE' | 'MEDIA';
   readonly voteDirection?: number | null;
   readonly commentId?: string | null;
   readonly threadId?: string | null;
   readonly mediaPath?: string;
   readonly sourceUrl?: string;
};

/** Payload of the `live_threads` Socket.IO event: threads that currently have a Disqus live stream. */
export type LiveThreadsMessage = {
   threads: { threadId: string; forumId: string }[];
   added: string[];
   removed: string[];
   updatedAt: string;
};
