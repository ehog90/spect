import type { Comment, TickEvent, Vote } from '../types/live-events.types.js';

export const LIVE_EVENT_ROOMS = {
  comments: 'comments',
  ticks: 'ticks',
  votes: 'votes',
} as const;

export type LiveEventRoom =
  (typeof LIVE_EVENT_ROOMS)[keyof typeof LIVE_EVENT_ROOMS];

export interface LiveEventsClientEvents {
  'join-room': (room: LiveEventRoom) => void;
  'leave-room': (room: LiveEventRoom) => void;
}

export interface LiveEventsServerEvents {
  comments: (comment: Comment) => void;
  ticks: (tick: TickEvent) => void;
  votes: (vote: Vote) => void;
}