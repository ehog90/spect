import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type {
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type {
  BackfillProgressMessage,
  Comment,
  LiveThreadsMessage,
  SavedMedia,
  TickEvent,
  Vote,
} from '../types/live-events.types.js';
import { LIVE_EVENT_ROOMS } from './live-events.types.js';
import type {
  LiveEventsClientEvents,
  LiveEventsServerEvents,
  LiveEventRoom,
} from './live-events.types.js';

@WebSocketGateway({
  path: '/live',
  cors: { origin: /^http:\/\/localhost(?::\d+)?$/ },
})
export class LiveEventsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(LiveEventsGateway.name);
  private liveThreads: LiveThreadsMessage | null = null;
  private backfillProgress: BackfillProgressMessage | null = null;

  @WebSocketServer()
  private server: Server<LiveEventsClientEvents, LiveEventsServerEvents>;

  handleConnection(
    client: Socket<LiveEventsClientEvents, LiveEventsServerEvents>,
  ): void {
    this.logger.log(`🔌 Client connected: ${client.id}`);
    void client.join(LIVE_EVENT_ROOMS.live_threads);
    void client.join(LIVE_EVENT_ROOMS.backfill_progress);
    if (this.liveThreads) {
      client.emit('live_threads', this.liveThreads);
    }
    if (this.backfillProgress) {
      client.emit('backfill_progress', this.backfillProgress);
    }
  }

  handleDisconnect(
    client: Socket<LiveEventsClientEvents, LiveEventsServerEvents>,
  ): void {
    this.logger.log(`👋 Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('join-room')
  joinRoom(
    @ConnectedSocket()
    client: Socket<LiveEventsClientEvents, LiveEventsServerEvents>,
    @MessageBody() room: LiveEventRoom,
  ): void {
    void client.join(room);
    this.logger.log(`🚪 Client ${client.id} joined room: ${room}`);
  }

  @SubscribeMessage('leave-room')
  leaveRoom(
    @ConnectedSocket()
    client: Socket<LiveEventsClientEvents, LiveEventsServerEvents>,
    @MessageBody() room: LiveEventRoom,
  ): void {
    void client.leave(room);
    this.logger.log(`🚪 Client ${client.id} left room: ${room}`);
  }

  emitComment(comment: Comment): void {
    this.server.to(LIVE_EVENT_ROOMS.comments).emit('comments', comment);
    const author = comment.commentBody.author;
    this.logger.log(
      `💬 Emitted comment ${comment.commentBody.disqusId} by ${author.displayName || author.userName || author.userId} in thread ${comment.threadBody.threadId}`,
    );
  }

  emitSavedMedia(media: SavedMedia): void {
    this.server.to(LIVE_EVENT_ROOMS.saved_media).emit('saved_media', media);
    this.logger.log(
      `🖼️ Emitted saved media ${media.name} by ${media.lastUserName} in forum ${media.lastForum}`,
    );
  }

  emitTick(tick: TickEvent): void {
    this.server.to(LIVE_EVENT_ROOMS.ticks).emit('ticks', tick);
    this.logger.log('⏱️ Emitted ticks event');
  }

  emitVote(vote: Vote): void {
    this.server.to(LIVE_EVENT_ROOMS.votes).emit('votes', vote);
    this.logger.log(
      `🗳️ Emitted vote ${vote.voteId} by ${vote.voterUserId} for ${vote.recipientUserId} on comment ${vote.commentId}: ${vote.votePrev} -> ${vote.vote}`,
    );
  }

  emitRegoring(comment: Comment): void {
    this.server.to(LIVE_EVENT_ROOMS.regorings).emit('regorings', comment);
    const author = comment.commentBody.author;
    this.logger.log(
      `🔁 Emitted regoring ${comment.commentBody.disqusId} by ${author.displayName || author.userName || author.userId} in thread ${comment.threadBody.threadId}`,
    );
  }

  emitLiveThreads(message: LiveThreadsMessage): void {
    this.liveThreads = message;
    this.server.to(LIVE_EVENT_ROOMS.live_threads).emit('live_threads', message);
    this.logger.log(
      `📡 Emitted live threads: ${message.threads.length} live (+${message.added.length} -${message.removed.length})`,
    );
  }

  emitBackfillProgress(message: BackfillProgressMessage): void {
    this.backfillProgress = message;
    this.server
      .to(LIVE_EVENT_ROOMS.backfill_progress)
      .emit('backfill_progress', message);
    this.logger.log(
      `🗂️ Emitted backfill progress ${message.backfillId}: ${message.status} (${message.forumsCompleted}/${message.forumsTotal} forums, ${message.totalComments} comments)`,
    );
  }
}
