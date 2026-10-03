import { animate, AUTO_STYLE, state, style, transition, trigger } from '@angular/animations';
import { ChangeDetectionStrategy, Component, Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ITickEvent } from '@app/interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { concat, filter, map, of, switchMap, timer } from 'rxjs';
import { LiveDataService } from './../../services/live-data.service';

const FLASH_TIMEOUT_MS = 200;

@Component({
   selector: 'regor-live-stat-infobox',
   template: `
      <div class="ls-panel">
         <span class="ls-title">Megnyitás óta</span>
         <div class="ls-stats">
            <span [@tick]="commentsIncoming() ? 'incoming' : 'none'" class="ls-stat" title="Kommentek">
               <fa-icon icon="comments" class="ls-ico" />
               <b>{{ liveDataService.commentsCount() }}</b>
            </span>
            <span [@tick]="upvotesIncoming() ? 'incoming' : 'none'" class="ls-stat" title="Upvote-ok">
               <fa-icon icon="thumbs-up" class="ls-ico" />
               <b>{{ liveDataService.upvotesCount() }}</b>
            </span>
            <span [@tick]="downvotesIncoming() ? 'incoming' : 'none'" class="ls-stat" title="Downvote-ok">
               <fa-icon icon="thumbs-down" class="ls-ico" />
               <b>{{ liveDataService.downvotesCount() }}</b>
            </span>
            <span [@tick]="typingsIncoming() ? 'incoming' : 'none'" class="ls-stat" title="Gépelések">
               <fa-icon icon="keyboard" class="ls-ico" />
               <b>{{ liveDataService.typingsCount() }}</b>
            </span>
         </div>
      </div>
   `,
   styleUrls: ['./live-stat-infobox.component.scss'],
   animations: [
      trigger('tick', [
         state('incoming', style({ opacity: '0.5' })),
         state('none', style({ opacity: AUTO_STYLE })),
         transition('* <=> *', animate(200)),
      ]),
   ],
   imports: [FaIconComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LiveStatInfoboxComponent {
   liveDataService = inject(LiveDataService);

   // #region Properties (4)

   public readonly commentsIncoming = this.flashOn((tick) => tick.eventType === 'COMMENT');
   public readonly downvotesIncoming = this.flashOn(
      (tick) => tick.eventType === 'VOTE' && tick.voteDirection === -1,
   );
   public readonly typingsIncoming = this.flashOn((tick) => tick.eventType === 'TYPING');
   public readonly upvotesIncoming = this.flashOn(
      (tick) => tick.eventType === 'VOTE' && tick.voteDirection === 1,
   );

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Private Methods (1)

   /** Flips to true on each matching tick, then back to false after a short flash. */
   private flashOn(predicate: (tick: ITickEvent) => boolean): Signal<boolean> {
      return toSignal(
         this.liveDataService.tickEvents.pipe(
            filter(predicate),
            switchMap(() => concat(of(true), timer(FLASH_TIMEOUT_MS).pipe(map(() => false)))),
         ),
         { initialValue: false },
      );
   }

   // #endregion Private Methods (1)
}
