import { animate, style, transition, trigger } from '@angular/animations';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { environment } from 'environments/environment';
import { ToastrService } from 'ngx-toastr';
import { distinctUntilChanged } from 'rxjs/operators';

import { EventType, IComment, ILiveCommentEvent, IVote } from './../../interfaces';
import { LiveDataService } from './../../services/live-data.service';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { FormsModule } from '@angular/forms';
import { CommentComponent } from '../comment/comment.component';
import { VoteViewComponent } from '../vote-view/vote-view.component';

@UntilDestroy()
@Component({
   selector: 'regor-live-test',
   template: `
      <h2 class="text-primary">Kommentek élőben (Béta)</h2>
      <div class="row mb-1 mb-md-2">
         <div class="col-12 col-lg-6 text-primary">
            <span class="me-1"> Események: </span>
            <button
               class="btn btn-primary me-1"
               [class.btn-secondary]="!commentsOn"
               [class.btn-primary]="commentsOn"
               (click)="toggleEvent('comment')"
            >
               Kommentek
            </button>
            <button
               class="btn btn-primary me-1"
               [class.btn-secondary]="!votesOn"
               [class.btn-primary]="votesOn"
               (click)="toggleEvent('vote')"
            >
               Érdékelések
            </button>
         </div>
         <div class="col-12 col-lg-6 text-primary mt-1 mt-md-0">
            <div class="input-group">
               <input
                  type="text"
                  class="form-control spect-input"
                  placeholder="Add meg a szűrőt"
                  [(ngModel)]="filter"
               />
            </div>
         </div>
      </div>
      @if (events.length === 0) {
         <h3 class="text-primary">Várakozás</h3>
      }
      <div class="row">
         <div class="col-12">
            @for (event of displayedEvents; track event) {
               <div class="border-top pt-1 pb-1 border-primary">
                  @if (event.type === 'comment') {
                     <div>
                        <h5 class="text-primary">Új komment</h5>
                     </div>
                  }
                  @if (isComment(event.type, event.event)) {
                     <regor-comment [comment]="event.event" [highlights]="[filter]"></regor-comment>
                  }
                  @if (isVote(event.type, event.event)) {
                     <regor-vote-view [vote]="event.event"></regor-vote-view>
                  }
               </div>
            }
         </div>
      </div>
   `,
   styleUrls: ['./live-test.component.scss'],
   animations: [
      trigger('fadeIn', [
         transition(':enter', [style({ opacity: '0' }), animate('.5s ease-out', style({ opacity: '1' }))]),
      ]),
   ],
   standalone: true,
   imports: [FormsModule, CommentComponent, VoteViewComponent],
})
export class LiveTestComponent implements OnInit, OnDestroy {
   private toastrService = inject(ToastrService);
   private liveDataService = inject(LiveDataService);

   // #region Properties (5)
   private _filter = '';

   public displayedEventTypes: EventType[] = ['vote', 'comment'];
   public events: ILiveCommentEvent[] = [];

   public get filter() {
      return this._filter;
   }

   public set filter(value: string) {
      this._filter = value;
      if (value) {
         this.disableEvent('vote');
      }
   }

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (4)

   public get commentsOn() {
      return this.displayedEventTypes.indexOf('comment') !== -1;
   }

   public isComment(eventType: EventType, event: IComment | IVote): event is IComment {
      return eventType === 'comment';
   }

   public isVote(eventType: EventType, event: IComment | IVote): event is IVote {
      return eventType === 'vote';
   }

   public get displayedEvents(): ILiveCommentEvent[] {
      const typeFiltered = this.events.filter((event) => this.displayedEventTypes.indexOf(event.type) !== -1);

      if (!this.filter) {
         return typeFiltered;
      } else {
         return typeFiltered.filter((event) => {
            if (this.isComment(event.type, event.event)) {
               const message = event.event.commentBody.message.raw;
               return message.search(this.filter) !== -1;
            }
            return true;
         });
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
      await this.liveDataService.stopLiveVotes();
      await this.liveDataService.stopLiveComments();
      this.toastrService.info('Kapcsolat bontva', 'Élő adatok');
   }

   public async ngOnInit() {
      this.liveDataService.startLiveVotes();
      this.liveDataService.startLiveComments();
      this.liveDataService.commentEvents
         .pipe(distinctUntilChanged(), untilDestroyed(this))
         .subscribe((event) => this.pushEvent({ type: 'comment', event }));
      this.liveDataService.voteEvents
         .pipe(distinctUntilChanged(), untilDestroyed(this))
         .subscribe((event) => this.pushEvent({ type: 'vote', event }));
   }

   public pushEvent(event: ILiveCommentEvent) {
      this.events.unshift(event);
      if (this.events.length === 250) {
         this.events.pop();
      }
   }

   // #endregion Public Methods (5)
}
