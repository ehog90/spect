import { Component, Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TickEvent } from '@app/types/live.type';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { concat, filter, map, of, switchMap, timer } from 'rxjs';
import { LiveDataService } from './../../services/live-data.service';

const FLASH_TIMEOUT_MS = 200;

type LiveStat = {
   readonly label: string;
   readonly icon: IconProp;
   readonly count: Signal<number>;
   readonly incoming: Signal<boolean>;
};

@Component({
   selector: 'regor-live-stat-infobox',
   template: `
      <section class="ls-panel" aria-labelledby="ls-title">
         <span class="ls-title" id="ls-title">Megnyitás óta</span>
         <ul class="ls-stats">
            @for (stat of stats; track stat.label) {
               <li class="ls-stat" [class.incoming]="stat.incoming()" [title]="stat.label">
                  <fa-icon [icon]="stat.icon" class="ls-ico" />
                  <b>{{ stat.count() }}</b>
                  <span class="ls-sr-only">{{ stat.label }}</span>
               </li>
            }
         </ul>
      </section>
   `,
   styleUrls: ['./live-stat-infobox.component.scss'],
   imports: [FaIconComponent],
})
export class LiveStatInfoboxComponent {
   liveDataService = inject(LiveDataService);

   // #region Properties (5)

   public readonly commentsIncoming = this.flashOn((tick) => tick.eventType === 'COMMENT');
   public readonly downvotesIncoming = this.flashOn(
      (tick) => tick.eventType === 'VOTE' && tick.voteDirection === -1,
   );
   public readonly typingsIncoming = this.flashOn((tick) => tick.eventType === 'TYPING');
   public readonly upvotesIncoming = this.flashOn(
      (tick) => tick.eventType === 'VOTE' && tick.voteDirection === 1,
   );

   public readonly stats: readonly LiveStat[] = [
      {
         label: 'Kommentek',
         icon: 'comments',
         count: this.liveDataService.commentsCount,
         incoming: this.commentsIncoming,
      },
      {
         label: 'Upvote-ok',
         icon: 'thumbs-up',
         count: this.liveDataService.upvotesCount,
         incoming: this.upvotesIncoming,
      },
      {
         label: 'Downvote-ok',
         icon: 'thumbs-down',
         count: this.liveDataService.downvotesCount,
         incoming: this.downvotesIncoming,
      },
      {
         label: 'Gépelések',
         icon: 'keyboard',
         count: this.liveDataService.typingsCount,
         incoming: this.typingsIncoming,
      },
   ];

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Private Methods (1)

   /** Flips to true on each matching tick, then back to false after a short flash. */
   private flashOn(predicate: (tick: TickEvent) => boolean): Signal<boolean> {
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
