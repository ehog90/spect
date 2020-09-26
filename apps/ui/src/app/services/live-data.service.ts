import { Injectable } from '@angular/core';
import { IComment } from '@app/interfaces';
import * as signalR from '@aspnet/signalr';
import { environment } from 'environments/environment';
import { Subject } from 'rxjs';

import { ITickEvent, IVote } from './../interfaces';

@Injectable({
   providedIn: 'root',
})
export class LiveDataService {
   // #region Properties (5)

   private commentEventsConnection: signalR.HubConnection;
   private voteEventsConnection: signalR.HubConnection;
   private tickEventsConnection: signalR.HubConnection;
   private _commentsCount = 0;
   private _votesCount = 0;
   private _upvotesCount = 0;
   private _downvotesCount = 0;

   public readonly commentEvents = new Subject<IComment>();
   public readonly tickEvents = new Subject<ITickEvent>();
   public readonly voteEvents = new Subject<IVote>();

   public get commentsCount() {
      return this._commentsCount;
   }
   public get votesCount() {
      return this._votesCount;
   }

   public get upvotesCount() {
      return this._upvotesCount;
   }

   public get downvotesCount() {
      return this._downvotesCount;
   }

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor() {
      this.startTicks();
   }

   // #endregion Constructors (1)

   // #region Public Accessors (3)

   public get baseUrl() {
      return environment.production ? 'api/hubs' : 'http://localhost:5003/api/hubs';
   }

   public get commentEventsEndpoint(): string {
      return `${this.baseUrl}/comment-events`;
   }

   public get tickEventsEndpoint(): string {
      return `${this.baseUrl}/tick-events`;
   }

   public get voteEventsEndpoint(): string {
      return `${this.baseUrl}/vote-events`;
   }

   // #endregion Public Accessors (3)

   // #region Public Methods (3)

   public async startLiveComments() {
      this.commentEventsConnection = new signalR.HubConnectionBuilder()
         .withUrl(this.commentEventsEndpoint)
         .build();
      await this.commentEventsConnection.start();
      this.commentEventsConnection.on('Comment', (args) => {
         this.commentEvents.next(args);
      });
   }

   public async startTicks() {
      this.tickEventsConnection = new signalR.HubConnectionBuilder().withUrl(this.tickEventsEndpoint).build();
      await this.tickEventsConnection.start();
      this.tickEventsConnection.on('LiveTick', (tickEvent: ITickEvent) => {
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
   }

   public async stopLiveComments() {
      await this.commentEventsConnection?.stop();
   }

   public async startLiveVotes() {
      this.voteEventsConnection = new signalR.HubConnectionBuilder().withUrl(this.voteEventsEndpoint).build();
      await this.voteEventsConnection.start();
      this.voteEventsConnection.on('Vote', (args) => {
         this.voteEvents.next(args);
      });
   }

   public async stopLiveVotes() {
      await this.commentEventsConnection?.stop();
   }

   // #endregion Public Methods (3)
}
