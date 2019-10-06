import { animate, style, transition, trigger } from '@angular/animations';
import { Component, OnDestroy, OnInit } from '@angular/core';
import * as signalR from '@aspnet/signalr';
import { ObservableComponent } from '@components-base/observable.component';
import { environment } from 'environments/environment';
import { ToastrService } from 'ngx-toastr';
import { Subject } from 'rxjs';
import { distinctUntilChanged } from 'rxjs/operators';

import { IComment, IVote } from './../../interfaces';

@Component({
  selector: 'regor-live-test',
  templateUrl: './live-test.component.html',
  styleUrls: ['./live-test.component.scss'],
  animations: [
    trigger('fadeIn', [
      transition(':enter', [style({ opacity: '0' }), animate('.5s ease-out', style({ opacity: '1' }))])
    ])
  ]
})
export class LiveTestComponent extends ObservableComponent implements OnInit, OnDestroy {
  // #region Properties (5)

  public get signalREndpoint(): string {
    return environment.production ? 'api/comment-events' : 'http://localhost:5003/api/comment-events';
  }

  private connection: signalR.HubConnection;
  private incomingComments = new Subject<IComment>();
  private incomingVotes = new Subject<IVote>();

  public comments: IComment[] = [];
  public votes: IVote[] = [];

  // #endregion Properties (5)

  // #region Constructors (1)

  constructor(private toastrService: ToastrService) {
    super();
  }

  // #endregion Constructors (1)

  // #region Public Methods (2)

  public async ngOnDestroy() {
    await this.connection.stop();
    this.toastrService.info('Kapcsolat bontva', 'Élő adatok');
  }

  public async ngOnInit() {
    this.connection = new signalR.HubConnectionBuilder().withUrl(this.signalREndpoint).build();
    await this.connection.start();
    this.toastrService.info('Csatlakoztatva', 'Élő adatok');
    this.connection.on('Comment', args => {
      this.incomingComments.next(args);
    });
    this.connection.on('Vote', args => {
      this.incomingVotes.next(args);
    });
    const commentsSubscription = this.incomingComments.pipe(distinctUntilChanged()).subscribe(comment => {
      this.comments.unshift(comment);
      if (this.comments.length === 250) {
        this.comments.pop();
      }
    });
    const votesSubscription = this.incomingVotes.pipe(distinctUntilChanged()).subscribe(vote => {
      this.votes.unshift(vote);
      if (this.votes.length === 250) {
        this.votes.pop();
      }
    });
    this.addSubscription(commentsSubscription, votesSubscription);
  }

  // #endregion Public Methods (2)
}
