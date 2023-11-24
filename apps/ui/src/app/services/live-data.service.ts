import { Injectable } from '@angular/core';
import { IComment } from '@app/interfaces';
import { HubConnection, HubConnectionBuilder } from '@microsoft/signalr';
import { environment } from 'environments/environment';
import { Subject } from 'rxjs';

import { ITickEvent, IVote } from './../interfaces';

@Injectable({
   providedIn: 'root',
})
export class LiveDataService {
   // #region Properties (10)

   private _commentsCount = 0;
   private _downvotesCount = 0;
   private _upvotesCount = 0;
   private _votesCount = 0;
   private commentEventsConnection: HubConnection;
   private tickEventsConnection: HubConnection;
   private voteEventsConnection: HubConnection;

   public readonly commentEvents = new Subject<IComment>();
   public readonly tickEvents = new Subject<ITickEvent>();
   public readonly voteEvents = new Subject<IVote>();

   // #endregion Properties (10)

   // #region Public Accessors (8)

   public get baseUrl() {
      return environment.production ? 'api/hubs' : 'http://localhost:5003/api/hubs';
   }

   public get commentEventsEndpoint(): string {
      return `${this.baseUrl}/comment-events`;
   }

   public get commentsCount() {
      return this._commentsCount;
   }

   public get downvotesCount() {
      return this._downvotesCount;
   }

   public get tickEventsEndpoint(): string {
      return `${this.baseUrl}/tick-events`;
   }

   public get upvotesCount() {
      return this._upvotesCount;
   }

   public get voteEventsEndpoint(): string {
      return `${this.baseUrl}/vote-events`;
   }

   public get votesCount() {
      return this._votesCount;
   }

   // #endregion Public Accessors (8)

   // #region Public Methods (6)

   public async startLiveComments() {
      await this.commentEventsConnection?.stop();
      this.commentEventsConnection = new HubConnectionBuilder().withUrl(this.commentEventsEndpoint).build();
      await this.commentEventsConnection.start();
      this.commentEventsConnection.on('Comment', (args) => {
         this.commentEvents.next(args);
      });
   }

   public async startLiveVotes() {
      await this.voteEventsConnection?.stop();
      this.voteEventsConnection = new HubConnectionBuilder().withUrl(this.voteEventsEndpoint).build();
      await this.voteEventsConnection.start();
      this.voteEventsConnection.on('Vote', (args) => {
         this.voteEvents.next(args);
      });
   }

   public async startTicks() {
      this.tickEventsConnection?.stop();
      this.tickEventsConnection = new HubConnectionBuilder().withUrl(this.tickEventsEndpoint).build();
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

   public async stopLiveVotes() {
      await this.commentEventsConnection?.stop();
   }

   public async stopTicks() {
      await this.tickEventsConnection.stop();
   }

   // #endregion Public Methods (6)
}
