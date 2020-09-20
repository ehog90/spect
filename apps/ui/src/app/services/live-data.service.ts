import { Injectable } from '@angular/core';
import * as signalR from '@aspnet/signalr';
import { environment } from 'environments/environment';
import { Subject } from 'rxjs';

import { ILiveTick } from './../interfaces';

@Injectable({
   providedIn: 'root',
})
export class LiveDataService {
   private connection: signalR.HubConnection;
   public readonly liveTickEvents = new Subject<ILiveTick>();

   public get signalREndpoint(): string {
      return environment.production ? 'api/comment-events' : 'http://localhost:5003/api/comment-events';
   }

   constructor() {
      this.connection = new signalR.HubConnectionBuilder().withUrl(this.signalREndpoint).build();
      this.connection.start();

      this.connection.on('LiveTick', (args) => {
         this.liveTickEvents.next(args);
      });
   }
}
