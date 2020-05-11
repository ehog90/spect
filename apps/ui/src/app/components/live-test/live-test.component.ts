import { animate, style, transition, trigger } from '@angular/animations';
import { Component, OnDestroy, OnInit } from '@angular/core';
import * as signalR from '@aspnet/signalr';
import { ObservableComponent } from '@components-base/observable.component';
import { environment } from 'environments/environment';
import { ToastrService } from 'ngx-toastr';
import { Subject } from 'rxjs';
import { distinctUntilChanged } from 'rxjs/operators';

import { EventType, IComment, ILiveEvent, IVote } from './../../interfaces';

@Component({
   selector: 'regor-live-test',
   templateUrl: './live-test.component.html',
   styleUrls: ['./live-test.component.scss'],
   animations: [
      trigger('fadeIn', [
         transition(':enter', [style({ opacity: '0' }), animate('.5s ease-out', style({ opacity: '1' }))]),
      ]),
   ],
})
export class LiveTestComponent extends ObservableComponent implements OnInit, OnDestroy {
   // #region Properties (5)

   private connection: signalR.HubConnection;
   private incomingComments = new Subject<IComment>();
   private incomingVotes = new Subject<IVote>();
   private _filter = '';

   public displayedEventTypes: EventType[] = ['vote', 'comment'];
   public events: ILiveEvent[] = [];
   public get filter() {
      return this._filter;
   }
   public set filter(value: string) {
      this._filter = value;
      if (value) {
         this.disableEvent('vote');
      }
   }

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor(private toastrService: ToastrService) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Accessors (4)

   public get commentsOn() {
      return this.displayedEventTypes.indexOf('comment') !== -1;
   }

   public get displayedEvents(): ILiveEvent[] {
      const typeFiltered = this.events.filter((event) => this.displayedEventTypes.indexOf(event.type) !== -1);

      if (!this.filter) {
         return typeFiltered;
      } else {
         const filtered = typeFiltered.filter((event) => {
            if (event.type === 'comment') {
               const comment = event.event as IComment;
               const message = comment.commentBody.message.raw;
               return message.search(this.filter) !== -1;
            }
            return true;
         });
         return filtered;
      }
   }

   public get signalREndpoint(): string {
      return environment.production ? 'api/comment-events' : 'http://localhost:5003/api/comment-events';
   }

   public get votesOn() {
      return this.displayedEventTypes.indexOf('vote') !== -1;
   }

   // #endregion Public Accessors (4)

   // #region Public Methods (5)

   public disableEvent(event: EventType) {
      if (this.displayedEventTypes.indexOf(event) !== -1) {
         this.displayedEventTypes = this.displayedEventTypes.filter((e) => e !== event);
      }
   }

   public enableEvent(event: EventType) {
      if (this.displayedEventTypes.indexOf(event) === -1) {
         this.displayedEventTypes.push(event);
         if (event === 'vote') {
            this.filter = '';
         }
      }
   }

   public toggleEvent(event: EventType) {
      if (this.displayedEventTypes.indexOf(event) !== -1) {
         this.disableEvent(event);
      } else {
         this.enableEvent(event);
      }
   }

   public async ngOnDestroy() {
      await this.connection.stop();
      this.toastrService.info('Kapcsolat bontva', 'Élő adatok');
   }

   public async ngOnInit() {
      this.connection = new signalR.HubConnectionBuilder().withUrl(this.signalREndpoint).build();
      await this.connection.start();
      this.toastrService.info('Csatlakoztatva', 'Élő adatok');
      this.connection.on('Comment', (args) => {
         this.incomingComments.next(args);
      });
      this.connection.on('Vote', (args) => {
         this.incomingVotes.next(args);
      });
      const commentsSubscription = this.incomingComments
         .pipe(distinctUntilChanged())
         .subscribe((event) => this.pushEvent({ type: 'comment', event }));
      const votesSubscription = this.incomingVotes
         .pipe(distinctUntilChanged())
         .subscribe((event) => this.pushEvent({ type: 'vote', event }));

      this.addSubscription(commentsSubscription, votesSubscription);
   }

   public pushEvent(event: ILiveEvent) {
      this.events.unshift(event);
      if (this.events.length === 250) {
         this.events.pop();
      }
   }

   // #endregion Public Methods (5)
}
