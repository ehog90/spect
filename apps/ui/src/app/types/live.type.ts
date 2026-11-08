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

/** Payload of the `recent_active_users` Socket.IO event. Every message is the whole dataset, so it replaces the local state. */
export type RecentActiveUsersMessage = {
   /** Activity window the snapshot covers, in minutes. */
   windowMinutes: number;
   /** Every forum with at least one active user in the window, sorted by forumId. */
   forums: {
      forumId: string;
      /** Sorted by lastActiveAt descending, then userId ascending. */
      users: { userId: string; lastActiveAt: string }[];
   }[];
   /** ISO 8601 timestamp of when the message was published. */
   updatedAt: string;
};

/** Payload of the `live_threads` Socket.IO event: threads that currently have a Disqus live stream. */
export type LiveThreadsMessage = {
   threads: { threadId: string; forumId: string }[];
   added: string[];
   removed: string[];
   updatedAt: string;
};
