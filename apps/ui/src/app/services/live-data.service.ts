import { Injectable, signal } from '@angular/core';
import { IComment, IMedia, ITickEvent, IVote, LiveThreadsMessage } from '@app/interfaces';
import { io, type Socket } from 'socket.io-client';
import { environment } from 'environments/environment';
import { Subject } from 'rxjs';
import { LiveDataSimulator } from './live-data.simulator';

type LiveRoom = 'comments' | 'ticks' | 'votes' | 'saved_media' | 'regorings';

interface LiveServerEvents {
   comments: (comment: IComment) => void;
   ticks: (tickEvent: ITickEvent) => void;
   votes: (vote: IVote) => void;
   saved_media: (media: IMedia) => void;
   regorings: (comment: IComment) => void;
   live_threads: (message: LiveThreadsMessage) => void;
}

interface LiveClientEvents {
   'join-room': (room: LiveRoom) => void;
   'leave-room': (room: LiveRoom) => void;
}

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
   private activeRooms = new Set<LiveRoom>();
   private simulator?: LiveDataSimulator;
   private socket?: Socket<LiveServerEvents, LiveClientEvents>;

   public readonly commentEvents = new Subject<IComment>();
   public readonly mediaEvents = new Subject<IMedia>();
   public readonly regoringEvents = new Subject<IComment>();
   public readonly tickEvents = new Subject<ITickEvent>();
   public readonly voteEvents = new Subject<IVote>();

   // #endregion Properties (11)

   // #region Public Accessors (8)

   public get commentsCount() {
      return this._commentsCount.asReadonly();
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

   public async stopLiveComments() {
      this.stopRoom('comments');
   }

   public async stopLiveVotes() {
      this.stopRoom('votes');
   }

   public async stopTicks() {
      this.stopRoom('ticks');
   }

   private async startRoom(room: LiveRoom) {
      this.activeRooms.add(room);
      if (environment.simulateLiveData) {
         this.startSimulator();
         return;
      }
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
      if (environment.simulateLiveData) {
         if (this.activeRooms.size === 0) {
            this.simulator?.stop();
            this.simulator = undefined;
            this._connected.set(false);
         }
         return;
      }
      if (this.socket?.connected) {
         this.socket.emit('leave-room', room);
      }
      if (this.activeRooms.size === 0) {
         this.socket?.disconnect();
         this.socket = undefined;
         this._connected.set(false);
      }
   }

   private createSocket(): Socket<LiveServerEvents, LiveClientEvents> {
      const socket = io(environment.production ? undefined : 'http://localhost:5011', {
         autoConnect: false,
         path: environment.production ? '/api/socket' : '/live',
      }) as Socket<LiveServerEvents, LiveClientEvents>;
      socket.on('connect', () => {
         this._connected.set(true);
         this.activeRooms.forEach((room) => socket.emit('join-room', room));
      });
      socket.on('disconnect', () => {
         this._connected.set(false);
         this._liveThreadIds.set(new Set());
      });
      socket.on('comments', (comment: IComment) => this.commentEvents.next(comment));
      socket.on('ticks', (tickEvent: ITickEvent) => this.handleTick(tickEvent));
      socket.on('votes', (vote: IVote) => this.voteEvents.next(vote));
      socket.on('saved_media', (media: IMedia) => this.mediaEvents.next(media));
      socket.on('regorings', (comment: IComment) => this.regoringEvents.next(comment));
      socket.on('live_threads', (message: LiveThreadsMessage) =>
         this._liveThreadIds.set(new Set(message.threads.map((thread) => thread.threadId))),
      );
      this.socket = socket;
      return socket;
   }

   private handleTick(tickEvent: ITickEvent) {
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

   private startSimulator() {
      this.simulator ??= new LiveDataSimulator({
         isRoomActive: (room) => this.activeRooms.has(room),
         emitComment: (comment) => this.commentEvents.next(comment),
         emitRegoring: (comment) => this.regoringEvents.next(comment),
         emitTick: (tick) => this.handleTick(tick),
         emitVote: (vote) => this.voteEvents.next(vote),
      });
      this.simulator.start();
      this._connected.set(true);
   }

   // #endregion Public Methods (8)
}
