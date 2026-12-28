import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { format } from 'date-fns';
import { catchError, of } from 'rxjs';
import { CampAnalysis, InteractionData, RoleMember } from '@app/types/vote.type';
import { UserDataService } from '@services/data/user-data.service';
import { findEscalation, findRoles } from '../interaction-analysis';
import { buildNameLookup } from '../interaction-relations';

/** Names listed of a camp or of arriving users before the rest is only counted. */
const LISTED = 8;

/** Camps, flare-ups and roles of the interactions drawn by a 3D view. */
@Component({
   selector: 'regor-interaction-insights',
   templateUrl: './interaction-insights.component.html',
   styleUrl: './interaction-insights.component.scss',
   imports: [DatePipe, FaIconComponent, RouterLink],
})
export class InteractionInsightsComponent {
   private readonly userData = inject(UserDataService);

   public readonly data = input.required<InteractionData>();
   public readonly camps = input.required<CampAnalysis>();
   public readonly open = input(true);
   /** What the times of the activity mean, shown under the chart. */
   public readonly timeNote = input('');

   protected readonly escalation = computed(() => findEscalation(this.data()));

   protected readonly campLists = computed(() =>
      this.camps().camps.map((members, index) => ({
         label: index === 0 ? 'A tábor' : 'B tábor',
         size: members.length,
         members: members.slice(0, LISTED),
      })),
   );

   protected readonly roleLists = computed(() => {
      const { magnets, provocateurs, voters, voterCount } = findRoles(this.data());
      const lists: { label: string; hint: string; unit: string; members: RoleMember[] }[] = [
         { label: 'Válaszmágnes', hint: 'A legtöbben neki válaszoltak.', unit: 'válasz', members: magnets },
         {
            label: 'Lepontozott provokátor',
            hint: 'Sok szavazatot kapott, legalább a fele downvote.',
            unit: 'downvote',
            members: provocateurs,
         },
      ];
      if (voters) {
         lists.push({
            label: `Csak szavazó (${voterCount})`,
            hint: 'Szavazott, de nem kommentelt.',
            unit: 'szavazat',
            members: voters,
         });
      }
      return lists;
   });

   protected readonly chart = computed(() => {
      const escalation = this.escalation();
      if (!escalation) return null;
      const max = Math.max(1, ...escalation.bars.map((b) => b.upvotes + b.downvotes));
      const pattern = escalation.step * escalation.bars.length > 24 * 3_600_000 ? 'MM.dd. HH:mm' : 'HH:mm';
      const label = (time: number) => format(time, pattern);
      return {
         pattern,
         from: label(escalation.bars[0].start),
         to: label(escalation.bars.at(-1)!.start + escalation.step),
         bars: escalation.bars.map((bar) => ({
            start: bar.start,
            hot: bar.hot,
            up: (bar.upvotes / max) * 100,
            down: (bar.downvotes / max) * 100,
            title: `${label(bar.start)} · ${bar.upvotes} upvote, ${bar.downvotes} downvote, ${bar.comments} komment`,
         })),
      };
   });

   protected readonly arrivals = computed(() => this.escalation()?.flashpoint?.arrivals ?? []);
   protected readonly listedArrivals = computed(() => this.arrivals().slice(0, LISTED));

   /** Only the users that are listed need a name. */
   private readonly shownIds = computed(
      () => {
         const { mostDownvoted } = this.camps();
         const ids = [
            ...this.campLists().flatMap((camp) => camp.members),
            ...this.roleLists().flatMap((list) => list.members.map((m) => m.userId)),
            ...this.listedArrivals(),
            ...(mostDownvoted ? [mostDownvoted.userId] : []),
         ];
         return [...new Set(ids)].sort();
      },
      { equal: (a, b) => a.join() === b.join() },
   );

   private readonly users = rxResource({
      params: () => (this.shownIds().length ? this.shownIds() : undefined),
      stream: ({ params }) => this.userData.getBulkUserInfo(params).pipe(catchError(() => of([]))),
   });
   private readonly names = computed(() => buildNameLookup(this.users.hasValue() ? this.users.value() : []));

   protected name(userId: string): string {
      return this.names()[userId]?.name ?? userId;
   }

   protected percent(value: number): string {
      return `${Math.round(value * 100)}%`;
   }
}
