import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { format } from 'date-fns';
import { catchError, of } from 'rxjs';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { NameLookup, User } from '@app/types/user.type';
import { CampAnalysis, EscalationBar, InteractionData, RoleMember } from '@app/types/vote.type';
import { UserDataService } from '@services/data/user-data.service';
import { findEscalation, findRoles, findSilent } from '../interaction-analysis';
import { buildNameLookup } from '../interaction-relations';

/** Names listed of a camp or of arriving users before the rest is only counted. */
const LISTED = 8;
/** Silent commenters shown at first, and added by each further step. */
const SILENT_PAGE = 24;

type RoleList = {
   key: 'magnets' | 'provocateurs' | 'voters';
   label: string;
   hint: string;
   unit: string;
   icon: IconProp;
   members: RoleMember[];
   /** The value of a full-width meter. */
   max: number;
};

/** Camps, flare-ups and roles of the interactions drawn by a 3D view. */
@Component({
   selector: 'regor-interaction-insights',
   templateUrl: './interaction-insights.component.html',
   styleUrl: './interaction-insights.component.scss',
   imports: [FaIconComponent, NgTemplateOutlet, ProfilePictureDirective, RouterLink],
})
export class InteractionInsightsComponent {
   private readonly userData = inject(UserDataService);

   public readonly data = input.required<InteractionData>();
   public readonly camps = input.required<CampAnalysis>();
   public readonly open = input(true);
   /** What the times of the activity mean, shown under the chart. */
   public readonly timeNote = input('');

   protected readonly escalation = computed(() => findEscalation(this.data()));
   protected readonly silentGroup = computed(() => findSilent(this.data()));
   protected readonly silentShown = signal(SILENT_PAGE);
   protected readonly silentListed = computed(
      () => this.silentGroup()?.members.slice(0, this.silentShown()) ?? [],
   );
   /** The bar of the chart pointed at. */
   protected readonly hovered = signal<number | null>(null);

   protected readonly campLists = computed(() =>
      this.camps().camps.map((members, index) => ({
         label: index === 0 ? 'A tábor' : 'B tábor',
         size: members.length,
         members: members.slice(0, LISTED),
      })),
   );

   protected readonly roleLists = computed(() => {
      const { magnets, provocateurs, voters, voterCount } = findRoles(this.data());
      const list = (role: Omit<RoleList, 'max'>): RoleList => ({
         ...role,
         max: Math.max(1, ...role.members.map((m) => m.value)),
      });
      const lists = [
         list({
            key: 'magnets',
            label: 'Válaszmágnes',
            hint: 'A legtöbben neki válaszoltak',
            unit: 'válasz',
            icon: ['fas', 'reply'],
            members: magnets,
         }),
         list({
            key: 'provocateurs',
            label: 'Lepontozott provokátor',
            hint: 'Sok szavazat, legalább a fele downvote',
            unit: 'downvote',
            icon: ['fas', 'thumbs-down'],
            members: provocateurs,
         }),
      ];
      if (voters) {
         lists.push(
            list({
               key: 'voters',
               label: 'Csak szavazó',
               hint: `${voterCount} résztvevő szavazott komment nélkül`,
               unit: 'szavazat',
               icon: ['fas', 'check-to-slot'],
               members: voters,
            }),
         );
      }
      return lists;
   });

   protected readonly chart = computed(() => {
      const escalation = this.escalation();
      if (!escalation) return null;
      const { bars, step, flashpoint } = escalation;
      const max = Math.max(1, ...bars.map((b) => Math.max(b.upvotes + b.downvotes, b.comments)));
      // Anything that happened stays visible next to a tall bar.
      const height = (value: number) => (value ? Math.max(2, (value / max) * 100) : 0);
      const start = bars[0].start;
      const span = step * bars.length;
      const pattern = span > 24 * 3_600_000 ? 'MM.dd. HH:mm' : 'HH:mm';
      const time = (at: number) => format(at, pattern);
      const range = (from: number, to: number) => `${time(from)} – ${time(to)}`;
      const sum = (pick: (bar: EscalationBar) => number) => bars.reduce((total, b) => total + pick(b), 0);
      const activity = (bar: EscalationBar) => bar.upvotes + bar.downvotes + bar.comments;
      const peak = bars.reduce((best, bar) => (activity(bar) > activity(best) ? bar : best));
      return {
         max,
         ticks: [0, 0.25, 0.5, 0.75, 1].map((at) => time(start + span * at)),
         bars: bars.map((bar) => ({
            start: bar.start,
            hot: bar.hot,
            up: height(bar.upvotes),
            down: height(bar.downvotes),
            comment: height(bar.comments),
            readout: { ...bar, label: range(bar.start, bar.start + step) },
         })),
         total: {
            label: 'Összesen',
            upvotes: sum((b) => b.upvotes),
            downvotes: sum((b) => b.downvotes),
            comments: sum((b) => b.comments),
         },
         peak: { time: range(peak.start, peak.start + step), count: activity(peak) },
         flashpoint: flashpoint && range(flashpoint.from, flashpoint.to),
      };
   });

   protected readonly readout = computed(() => {
      const chart = this.chart();
      const index = this.hovered();
      return chart && ((index === null ? null : chart.bars[index]?.readout) ?? chart.total);
   });

   protected readonly arrivals = computed(() => this.escalation()?.flashpoint?.arrivals ?? []);
   protected readonly listedArrivals = computed(() => this.arrivals().slice(0, LISTED));

   protected showMoreSilent() {
      this.silentShown.update((shown) => shown + SILENT_PAGE);
   }

   /** Only the users that are listed need a name. */
   private readonly shownIds = computed(
      () => {
         const { mostDownvoted } = this.camps();
         const ids = [
            ...this.campLists().flatMap((camp) => camp.members),
            ...this.roleLists().flatMap((list) => list.members.map((m) => m.userId)),
            ...this.silentListed().flatMap((m) => [m.userId, ...m.partners]),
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
   // The last known names stay while more are loaded, so a longer list does not flash IDs.
   private readonly names = linkedSignal<User[] | undefined, NameLookup>({
      source: () => (this.users.hasValue() ? this.users.value() : undefined),
      computation: (users, previous) => (users ? buildNameLookup(users) : (previous?.value ?? {})),
   });

   protected name(userId: string): string {
      return this.names()[userId]?.name ?? userId;
   }

   protected userName(userId: string): string {
      return this.names()[userId]?.userName ?? '';
   }

   protected initial(userId: string): string {
      return (Array.from(this.name(userId).trim())[0] ?? '?').toUpperCase();
   }

   protected percent(value: number): string {
      const percent = value * 100;
      return percent > 0 && percent < 1 ? '<1%' : `${Math.round(percent)}%`;
   }
}
