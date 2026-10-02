import { Injectable } from '@angular/core';
import { IComment, IMedia, ITickEvent, IVote } from '@app/interfaces';
import { io, type Socket } from 'socket.io-client';
import { environment } from 'environments/environment';
import { Subject } from 'rxjs';

type LiveRoom = 'comments' | 'ticks' | 'votes' | 'saved_media';

interface LiveServerEvents {
   comments: (comment: IComment) => void;
   ticks: (tickEvent: ITickEvent) => void;
   votes: (vote: IVote) => void;
   saved_media: (media: IMedia) => void;
}

interface LiveClientEvents {
   'join-room': (room: LiveRoom) => void;
   'leave-room': (room: LiveRoom) => void;
}

@Injectable({
   providedIn: 'root',
})
export class LiveDataService {
   // #region Properties (10)

   private _commentsCount = 0;
   private _downvotesCount = 0;
   private _upvotesCount = 0;
   private _votesCount = 0;
   private activeRooms = new Set<LiveRoom>();
   private socket?: Socket<LiveServerEvents, LiveClientEvents>;

   public readonly commentEvents = new Subject<IComment>();
   public readonly mediaEvents = new Subject<IMedia>();
   public readonly tickEvents = new Subject<ITickEvent>();
   public readonly voteEvents = new Subject<IVote>();

   // #endregion Properties (10)

   // #region Public Accessors (8)

   public get commentsCount() {
      return this._commentsCount;
   }

   public get downvotesCount() {
      return this._downvotesCount;
   }

   public get upvotesCount() {
      return this._upvotesCount;
   }

   public get votesCount() {
      return this._votesCount;
   }

   // #endregion Public Accessors (8)

   // #region Public Methods (6)

   public async startLiveComments() {
      await this.startRoom('comments');
   }

   public async startLiveMedia() {
      await this.startRoom('saved_media');
   }

   public async stopLiveMedia() {
      this.stopRoom('saved_media');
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
      if (this.socket?.connected) {
         this.socket.emit('leave-room', room);
      }
      if (this.activeRooms.size === 0) {
         this.socket?.disconnect();
         this.socket = undefined;
      }
   }

   private createSocket(): Socket<LiveServerEvents, LiveClientEvents> {
      const socket = io(environment.production ? undefined : 'http://localhost:5011', {
         autoConnect: false,
         path: environment.production ? '/api/socket' : '/live',
      }) as Socket<LiveServerEvents, LiveClientEvents>;
      socket.on('connect', () => {
         this.activeRooms.forEach((room) => socket.emit('join-room', room));
      });
      socket.on('comments', (comment: IComment) => this.commentEvents.next(comment));
      socket.on('ticks', (tickEvent: ITickEvent) => {
         switch (tickEvent.eventType) {
            case 'COMMENT':
               ++this._commentsCount;
               break;
            case 'VOTE':
               ++this._votesCount;
               if (tickEvent.voteDirection === 1) {
                  ++this._upvotesCount;
               } else if (tickEvent.voteDirection === -1) {
                  ++this._downvotesCount;
               }
               break;
         }
         this.tickEvents.next(tickEvent);
      });
      socket.on('votes', (vote: IVote) => this.voteEvents.next(vote));
      socket.on('saved_media', (media: IMedia) => this.mediaEvents.next(media));
      this.socket = socket;
      return socket;
   }

   // #endregion Public Methods (6)
}
