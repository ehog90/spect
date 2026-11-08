import type {
  BackfillProgressMessage,
  Comment,
  LiveThreadsMessage,
  RecentActiveUsersMessage,
  SavedMedia,
  TickEvent,
  Vote,
} from '../types/live-events.types.js';

export const LIVE_EVENT_ROOMS = {
  comments: 'comments',
  saved_media: 'saved_media',
  ticks: 'ticks',
  votes: 'votes',
  regorings: 'regorings',
  live_threads: 'live_threads',
  backfill_progress: 'backfill_progress',
  recent_active_users: 'recent_active_users',
} as const;

export type LiveEventRoom =
  (typeof LIVE_EVENT_ROOMS)[keyof typeof LIVE_EVENT_ROOMS];

export function threadRoom(threadId: string): string {
  return `thread:${threadId}`;
}

export type LiveEventsClientEvents = {
  'join-room': (room: LiveEventRoom) => void;
  'leave-room': (room: LiveEventRoom) => void;
  'join-thread': (threadId: string) => void;
  'leave-thread': (threadId: string) => void;
};

export type LiveEventsServerEvents = {
  comments: (comment: Comment) => void;
  saved_media: (media: SavedMedia) => void;
  ticks: (tick: TickEvent) => void;
  votes: (vote: Vote) => void;
  regorings: (comment: Comment) => void;
  live_threads: (message: LiveThreadsMessage) => void;
  backfill_progress: (message: BackfillProgressMessage) => void;
  recent_active_users: (message: RecentActiveUsersMessage) => void;
};
