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
  ContainerMetricsMessage,
  LiveThreadsMessage,
  RecentActiveUsersMessage,
  SavedMedia,
  TickEvent,
  Vote,
  OutdatedUsersBackfillProgressMessage,
} from '../types/live-events.types.js';
import { LIVE_EVENT_ROOMS, threadRoom } from './live-events.types.js';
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
  private readonly BACKFILL_STATE_TTL_MS = 30 * 60 * 1000; // 30 minutes
  private liveThreads: LiveThreadsMessage | null = null;
  private backfillProgress: BackfillProgressMessage | null = null;
  private backfillProgressTimestamp: number | null = null;
  private recentActiveUsers: RecentActiveUsersMessage | null = null;
  private outdatedUsersBackfillProgress: OutdatedUsersBackfillProgressMessage | null = null;
  private outdatedUsersBackfillProgressTimestamp: number | null = null;
  private readonly containerMetrics = new Map<string, ContainerMetricsMessage>();

  @WebSocketServer()
  private server: Server<LiveEventsClientEvents, LiveEventsServerEvents>;

  handleConnection(
    client: Socket<LiveEventsClientEvents, LiveEventsServerEvents>,
  ): void {
    this.logger.log(`🔌 Client connected: ${client.id}`);
    void client.join(LIVE_EVENT_ROOMS.live_threads);
    void client.join(LIVE_EVENT_ROOMS.backfill_progress);
    void client.join(LIVE_EVENT_ROOMS.outdated_users_backfill_progress);
    if (this.liveThreads) {
      client.emit('live_threads', this.liveThreads);
    }
    if (this.isBackfillProgressValid()) {
      client.emit('backfill_progress', this.backfillProgress!);
    }
    if (this.isOutdatedUsersBackfillProgressValid()) {
      client.emit('outdated_users_backfill_progress', this.outdatedUsersBackfillProgress!);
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
    if (room === LIVE_EVENT_ROOMS.recent_active_users && this.recentActiveUsers) {
      client.emit('recent_active_users', this.recentActiveUsers);
      this.logger.log(`📡 Sent recent active users state to client ${client.id}`);
    }
    if (room === LIVE_EVENT_ROOMS.container_metrics && this.containerMetrics.size > 0) {
      for (const metrics of this.containerMetrics.values()) {
        client.emit('container_metrics', metrics);
      }
      this.logger.log(`📡 Sent ${this.containerMetrics.size} container metrics entries to client ${client.id}`);
    }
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

  @SubscribeMessage('join-thread')
  joinThread(
    @ConnectedSocket()
    client: Socket<LiveEventsClientEvents, LiveEventsServerEvents>,
    @MessageBody() threadId: string,
  ): void {
    if (typeof threadId !== 'string' || threadId === '') {
      this.logger.warn(
        `⚠️ Client ${client.id} sent an invalid thread ID to join`,
      );
      return;
    }
    void client.join(threadRoom(threadId));
    this.logger.log(`🧵 Client ${client.id} joined thread ${threadId}`);
  }

  @SubscribeMessage('leave-thread')
  leaveThread(
    @ConnectedSocket()
    client: Socket<LiveEventsClientEvents, LiveEventsServerEvents>,
    @MessageBody() threadId: string,
  ): void {
    if (typeof threadId !== 'string' || threadId === '') {
      this.logger.warn(
        `⚠️ Client ${client.id} sent an invalid thread ID to leave`,
      );
      return;
    }
    void client.leave(threadRoom(threadId));
    this.logger.log(`🧵 Client ${client.id} left thread ${threadId}`);
  }

  emitComment(comment: Comment): void {
    this.server
      .to(
        this.targetRooms(
          LIVE_EVENT_ROOMS.comments,
          comment.threadBody.threadId,
        ),
      )
      .emit('comments', comment);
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
    this.server
      .to(this.targetRooms(LIVE_EVENT_ROOMS.ticks, tick.threadId))
      .emit('ticks', tick);
    this.logger.log('⏱️ Emitted ticks event');
  }

  emitVote(vote: Vote): void {
    this.server
      .to(this.targetRooms(LIVE_EVENT_ROOMS.votes, vote.threadId))
      .emit('votes', vote);
    this.logger.log(
      `🗳️ Emitted vote ${vote.voteId} by ${vote.voterUserId} for ${vote.recipientUserId} on comment ${vote.commentId}: ${vote.votePrev} -> ${vote.vote}`,
    );
  }

  emitRegoring(comment: Comment): void {
    this.server
      .to(
        this.targetRooms(
          LIVE_EVENT_ROOMS.regorings,
          comment.threadBody.threadId,
        ),
      )
      .emit('regorings', comment);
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
    this.backfillProgressTimestamp = Date.now();
    this.server
      .to(LIVE_EVENT_ROOMS.backfill_progress)
      .emit('backfill_progress', message);
    this.logger.log(
      `🗂️ Emitted backfill progress ${message.backfillId}: ${message.status} (${message.forumsCompleted}/${message.forumsTotal} forums, ${message.totalComments} comments)`,
    );
  }

  emitRecentActiveUsers(message: RecentActiveUsersMessage): void {
    this.recentActiveUsers = message;
    this.server
      .to(LIVE_EVENT_ROOMS.recent_active_users)
      .emit('recent_active_users', message);
    this.logger.log(
      `👥 Emitted recent active users: ${message.forums.length} forums, ${message.forums.reduce((total, forum) => total + forum.users.length, 0)} users`,
    );
  }

  emitOutdatedUsersBackfillProgress(message: OutdatedUsersBackfillProgressMessage): void {
    this.outdatedUsersBackfillProgress = message;
    this.outdatedUsersBackfillProgressTimestamp = Date.now();
    this.server
      .to(LIVE_EVENT_ROOMS.outdated_users_backfill_progress)
      .emit('outdated_users_backfill_progress', message);
    this.logger.log(
      `🔄 Emitted outdated users backfill progress: ${message.status} (${message.processed}/${message.total ?? '?'} users, ${message.updated} updated, ${message.failed} failed)`,
    );
  }

  emitContainerMetrics(message: ContainerMetricsMessage): void {
    this.containerMetrics.set(`${message.serviceName}/${message.replicaIndex}`, message);
    this.server.to(LIVE_EVENT_ROOMS.container_metrics).emit('container_metrics', message);
    this.logger.log(
      `📊 Emitted container metrics for ${message.serviceName}/${message.replicaIndex}: cpu=${message.cpuUsagePercent.toFixed(1)}% mem=${message.memoryUsagePercent.toFixed(1)}%`,
    );
  }

  // One broadcast covers both rooms, so a client joined to each of them still receives the event only once.
  private targetRooms(room: LiveEventRoom, threadId?: string | null): string[] {
    return threadId ? [room, threadRoom(threadId)] : [room];
  }

  private isBackfillProgressValid(): boolean {
    if (!this.backfillProgress || this.backfillProgressTimestamp === null) {
      return false;
    }
    return Date.now() - this.backfillProgressTimestamp < this.BACKFILL_STATE_TTL_MS;
  }

  private isOutdatedUsersBackfillProgressValid(): boolean {
    if (!this.outdatedUsersBackfillProgress || this.outdatedUsersBackfillProgressTimestamp === null) {
      return false;
    }
    return Date.now() - this.outdatedUsersBackfillProgressTimestamp < this.BACKFILL_STATE_TTL_MS;
  }
}
