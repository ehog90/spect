import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';

import { liveThread, newComment, newVote, pickAuthor, random, users } from './data.ts';
import type { LiveThreadsMessage, TickEvent } from './types.ts';

const liveThreads = (): LiveThreadsMessage => ({
  threads: [{ threadId: liveThread.info.threadId, forumId: liveThread.info.forumId }],
  added: [],
  removed: [],
  updatedAt: new Date().toISOString(),
});

/** Keeps the open streaming window of the live thread up to date, as comment-broker does. */
export function extendLiveWindow() {
  const window = liveThread.info.streamingTimeWindows?.at(-1);
  if (window) window.to = new Date().toISOString();
}

export function createSocket(server: HttpServer) {
  const io = new Server(server, { path: '/api/socket' });
  io.on('connection', (socket) => {
    socket.on('join-room', (room: string) => void socket.join(room));
    socket.on('leave-room', (room: string) => void socket.leave(room));
    socket.on('join-thread', (threadId: string) => void socket.join(`thread:${threadId}`));
    socket.on('leave-thread', (threadId: string) => void socket.leave(`thread:${threadId}`));
    socket.emit('live_threads', liveThreads());
  });
  return io;
}

/** One random comment, vote or typing event on the live thread, sent to the same rooms comment-stream uses. */
export function simulate(io: Server) {
  const threadId = liveThread.info.threadId;
  const threadRoom = `thread:${threadId}`;
  const tick = (event: Omit<TickEvent, 'threadId'>) => io.to('ticks').emit('ticks', { ...event, threadId });
  const roll = random(10);

  if (roll === 0) {
    tick({ eventType: 'TYPING' });
  } else if (roll <= 4 || !liveThread.comments.length) {
    const parent = random(2) ? liveThread.comments.at(-1 - random(10)) : undefined;
    const comment = newComment(liveThread, new Date(), pickAuthor(), parent);
    tick({ eventType: 'COMMENT', commentId: comment.commentBody.disqusId });
    io.to(['comments', threadRoom]).emit('comments', comment);
    if (comment.commentBody.message.raw.startsWith('Regor')) {
      io.to('regorings').emit('regorings', comment);
    }
  } else {
    const comment = liveThread.comments.at(-1 - random(Math.min(30, liveThread.comments.length)))!;
    const vote = newVote(liveThread, new Date(), users[random(users.length)], comment, random(4) ? 1 : -1);
    if (vote) {
      tick({ eventType: 'VOTE', voteDirection: vote.vote, commentId: vote.commentId });
      const { time: _, ...payload } = vote;
      io.to(['votes', threadRoom]).emit('votes', payload);
    }
  }
  extendLiveWindow();
}
