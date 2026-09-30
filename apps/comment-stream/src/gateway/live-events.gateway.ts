import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { Comment, TickEvent, Vote } from '../types/live-events.types.js';
import { LIVE_EVENT_ROOMS } from './live-events.types.js';
import type {
  LiveEventsClientEvents,
  LiveEventsServerEvents,
  LiveEventRoom,
} from './live-events.types.js';

@WebSocketGateway({ path: '/live' })
export class LiveEventsGateway {
  @WebSocketServer()
  private server: Server<LiveEventsClientEvents, LiveEventsServerEvents>;

  @SubscribeMessage('join-room')
  joinRoom(
    @ConnectedSocket()
    client: Socket<LiveEventsClientEvents, LiveEventsServerEvents>,
    @MessageBody() room: LiveEventRoom,
  ): void {
    void client.join(room);
  }

  @SubscribeMessage('leave-room')
  leaveRoom(
    @ConnectedSocket()
    client: Socket<LiveEventsClientEvents, LiveEventsServerEvents>,
    @MessageBody() room: LiveEventRoom,
  ): void {
    void client.leave(room);
  }

  emitComment(comment: Comment): void {
    this.server.to(LIVE_EVENT_ROOMS.comments).emit('comments', comment);
  }

  emitTick(tick: TickEvent): void {
    this.server.to(LIVE_EVENT_ROOMS.ticks).emit('ticks', tick);
  }

  emitVote(vote: Vote): void {
    this.server.to(LIVE_EVENT_ROOMS.votes).emit('votes', vote);
  }
}