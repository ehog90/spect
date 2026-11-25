import { Injectable, signal } from '@angular/core';
import { BackfillProgressMessage, OutdatedUsersBackfillProgressMessage } from '@app/types/backfill.type';
import { Comment } from '@app/types/comment.type';
import { ContainerMetricsMessage, TickEvent, LiveThreadsMessage, RecentActiveUsersMessage } from '@app/types/live.type';
import { Media } from '@app/types/media.type';
import { Vote } from '@app/types/vote.type';
import { io, type Socket } from 'socket.io-client';
import { Subject } from 'rxjs';

type LiveRoom =
   | 'comments'
   | 'ticks'
   | 'votes'
   | 'saved_media'
   | 'regorings'
   | 'backfill_progress'
   | 'outdated_users_backfill_progress'
   | 'recent_active_users'
   | 'container_metrics';

type LiveServerEvents = {
   comments: (comment: Comment) => void;
   ticks: (tickEvent: TickEvent) => void;
   votes: (vote: Vote) => void;
   saved_media: (media: Media) => void;
   regorings: (comment: Comment) => void;
   live_threads: (message: LiveThreadsMessage) => void;
   backfill_progress: (message: BackfillProgressMessage) => void;
   outdated_users_backfill_progress: (message: OutdatedUsersBackfillProgressMessage) => void;
   recent_active_users: (message: RecentActiveUsersMessage) => void;
   container_metrics: (message: ContainerMetricsMessage) => void;
};

type LiveClientEvents = {
   'join-room': (room: LiveRoom) => void;
   'leave-room': (room: LiveRoom) => void;
   'join-thread': (threadId: string) => void;
   'leave-thread': (threadId: string) => void;
};

@Injectable({
   providedIn: 'root',
})
export class LiveDataService {
   // #region Properties (11)

   private _commentsCount = signal(0);
   private _connected = signal(false);
   private _downvotesCount = signal(0);
   private _liveThreadIds = signal<ReadonlySet<string>>(new Set());
   private _typingsCount = signal(0);
   private _upvotesCount = signal(0);
   private _votesCount = signal(0);
   private _backfillProgress = signal<BackfillProgressMessage | null>(null);
   private _outdatedUsersBackfillProgress = signal<OutdatedUsersBackfillProgressMessage | null>(null);
   private _recentActiveUsers = signal<RecentActiveUsersMessage | null>(null);
   private _containerMetrics = signal<ReadonlyMap<string, ContainerMetricsMessage>>(new Map());
   private activeRooms = new Set<LiveRoom>();
   /** Threads this client wants events for (via `join-thread`), with the number of consumers per thread. */
   private threadSubscriptions = new Map<string, number>();
   private socket?: Socket<LiveServerEvents, LiveClientEvents>;

   public readonly commentEvents = new Subject<Comment>();
   public readonly mediaEvents = new Subject<Media>();
   public readonly regoringEvents = new Subject<Comment>();
   public readonly tickEvents = new Subject<TickEvent>();
   public readonly voteEvents = new Subject<Vote>();

   // #endregion Properties (11)

   // #region Public Accessors (8)

   public get commentsCount() {
      return this._commentsCount.asReadonly();
   }

   /** Latest backfill progress snapshot, or null if none has been received since connecting. */
   public get backfillProgress() {
      return this._backfillProgress.asReadonly();
   }

   /** Latest outdated users backfill (cron-triggered) snapshot, or null if none has been received since connecting. */
   public get outdatedUsersBackfillProgress() {
      return this._outdatedUsersBackfillProgress.asReadonly();
   }

   /** Latest recent active users snapshot, or null if none has been received yet. Kept while reconnecting. */
   public get recentActiveUsers() {
      return this._recentActiveUsers.asReadonly();
   }

   /** Latest container metrics per `serviceName/replicaIndex` key, or an empty map when the room is not active. */
   public get containerMetrics() {
      return this._containerMetrics.asReadonly();
   }

   public get connected() {
      return this._connected.asReadonly();
   }

   public get downvotesCount() {
      return this._downvotesCount.asReadonly();
   }

   /** IDs of threads that currently have a Disqus live stream. Empty while disconnected. */
   public get liveThreadIds() {
      return this._liveThreadIds.asReadonly();
   }

   public get typingsCount() {
      return this._typingsCount.asReadonly();
   }

   public get upvotesCount() {
      return this._upvotesCount.asReadonly();
   }

   public get votesCount() {
      return this._votesCount.asReadonly();
   }

   // #endregion Public Accessors (8)

   // #region Public Methods (8)

   public async startLiveComments() {
      await this.startRoom('comments');
   }

   public async startLiveMedia() {
      await this.startRoom('saved_media');
   }

   public async stopLiveMedia() {
      this.stopRoom('saved_media');
   }

   public async startLiveRegorings() {
      await this.startRoom('regorings');
   }

   public async stopLiveRegorings() {
      this.stopRoom('regorings');
   }

   public async startLiveVotes() {
      await this.startRoom('votes');
   }

   public async startTicks() {
      await this.startRoom('ticks');
   }

   public async startBackfillProgress() {
      await this.startRoom('backfill_progress');
   }

   public async stopBackfillProgress() {
      this.stopRoom('backfill_progress');
   }

   public async startOutdatedUsersBackfillProgress() {
      await this.startRoom('outdated_users_backfill_progress');
   }

   public async stopOutdatedUsersBackfillProgress() {
      this.stopRoom('outdated_users_backfill_progress');
   }

   public async startRecentActiveUsers() {
      await this.startRoom('recent_active_users');
   }

   public async stopRecentActiveUsers() {
      this.stopRoom('recent_active_users');
   }

   public async startContainerMetrics() {
      await this.startRoom('container_metrics');
   }

   public async stopContainerMetrics() {
      this.stopRoom('container_metrics');
   }

   public async stopLiveComments() {
      this.stopRoom('comments');
   }

   public async stopLiveVotes() {
      this.stopRoom('votes');
   }

   public async stopTicks() {
      this.stopRoom('ticks');
   }

   /**
    * Subscribes to the live `comments`, `regorings`, `votes` and `ticks` events of one thread. They arrive through the
    * same subjects as the global rooms, so consumers still filter by thread ID. Calls are counted per thread: every
    * `joinThread` needs a matching `leaveThread`.
    */
   public async joinThread(threadId: string) {
      this.threadSubscriptions.set(threadId, (this.threadSubscriptions.get(threadId) ?? 0) + 1);
      const socket = this.socket ?? this.createSocket();
      if (!socket.connected) {
         // The connect handler joins every wanted thread room.
         await this.waitForConnection(socket);
      } else if (this.threadSubscriptions.get(threadId) === 1) {
         socket.emit('join-thread', threadId);
      }
   }

   public leaveThread(threadId: string) {
      const consumers = this.threadSubscriptions.get(threadId);
      if (consumers === undefined) {
         return;
      }
      if (consumers > 1) {
         this.threadSubscriptions.set(threadId, consumers - 1);
         return;
      }
      this.threadSubscriptions.delete(threadId);
      if (this.socket?.connected) {
         this.socket.emit('leave-thread', threadId);
      }
      this.disconnectWhenIdle();
   }

   private async startRoom(room: LiveRoom) {
      this.activeRooms.add(room);
      const socket = this.socket ?? this.createSocket();
      if (!socket.connected) {
         await this.waitForConnection(socket);
      } else {
         socket.emit('join-room', room);
      }
   }

   private waitForConnection(socket: Socket<LiveServerEvents, LiveClientEvents>): Promise<void> {
      return new Promise((resolve, reject) => {
         const cleanup = () => {
            socket.off('connect', onConnect);
            socket.off('connect_error', onConnectError);
            socket.off('disconnect', onDisconnect);
         };
         const onConnect = () => {
            cleanup();
            resolve();
         };
         const onConnectError = (error: Error) => {
            cleanup();
            reject(error);
         };
         const onDisconnect = (reason: string) => {
            cleanup();
            reject(new Error(`Socket disconnected before connecting: ${reason}`));
         };

         socket.once('connect', onConnect);
         socket.once('connect_error', onConnectError);
         socket.once('disconnect', onDisconnect);
         socket.connect();
      });
   }

   private stopRoom(room: LiveRoom) {
      this.activeRooms.delete(room);
      if (room === 'recent_active_users') {
         this._recentActiveUsers.set(null);
      }
      if (room === 'container_metrics') {
         this._containerMetrics.set(new Map());
      }
      if (this.socket?.connected) {
         this.socket.emit('leave-room', room);
      }
      this.disconnectWhenIdle();
   }

   private disconnectWhenIdle() {
      if (this.activeRooms.size === 0 && this.threadSubscriptions.size === 0) {
         this.socket?.disconnect();
         this.socket = undefined;
         this._connected.set(false);
      }
   }

   private createSocket(): Socket<LiveServerEvents, LiveClientEvents> {
      const socket = io({
         autoConnect: false,
         path: '/api/socket',
      }) as Socket<LiveServerEvents, LiveClientEvents>;
      socket.on('connect', () => {
         this._connected.set(true);
         this.activeRooms.forEach((room) => socket.emit('join-room', room));
         this.threadSubscriptions.forEach((_, threadId) => socket.emit('join-thread', threadId));
      });
      socket.on('disconnect', () => {
         this._connected.set(false);
         this._liveThreadIds.set(new Set());
         this._backfillProgress.set(null);
         this._outdatedUsersBackfillProgress.set(null);
         this._containerMetrics.set(new Map());
      });
      socket.on('comments', (comment: Comment) => this.commentEvents.next(comment));
      socket.on('ticks', (tickEvent: TickEvent) => this.handleTick(tickEvent));
      socket.on('votes', (vote: Vote) => this.voteEvents.next(vote));
      socket.on('saved_media', (media: Media) => this.mediaEvents.next(media));
      socket.on('regorings', (comment: Comment) => this.regoringEvents.next(comment));
      socket.on('live_threads', (message: LiveThreadsMessage) =>
         this._liveThreadIds.set(new Set(message.threads.map((thread) => thread.threadId))),
      );
      socket.on('backfill_progress', (message: BackfillProgressMessage) =>
         this._backfillProgress.set(message),
      );
      socket.on('outdated_users_backfill_progress', (message: OutdatedUsersBackfillProgressMessage) =>
         this._outdatedUsersBackfillProgress.set(message),
      );
      socket.on('recent_active_users', (message: RecentActiveUsersMessage) =>
         this._recentActiveUsers.set(message),
      );
      socket.on('container_metrics', (message: ContainerMetricsMessage) =>
         this._containerMetrics.update((map) => {
            const next = new Map(map);
            next.set(`${message.serviceName}/${message.replicaIndex}`, message);
            return next;
         }),
      );
      this.socket = socket;
      return socket;
   }

   private handleTick(tickEvent: TickEvent) {
      switch (tickEvent.eventType) {
         case 'COMMENT':
            this._commentsCount.update((count) => count + 1);
            break;
         case 'VOTE':
            this._votesCount.update((count) => count + 1);
            if (tickEvent.voteDirection === 1) {
               this._upvotesCount.update((count) => count + 1);
            } else if (tickEvent.voteDirection === -1) {
               this._downvotesCount.update((count) => count + 1);
            }
            break;
         case 'TYPING':
            this._typingsCount.update((count) => count + 1);
            break;
      }
      this.tickEvents.next(tickEvent);
   }

   // #endregion Public Methods (8)
}
