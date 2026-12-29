import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { NameLookup, User } from '@app/types/user.type';
import { CampAnalysis, SilentGroup } from '@app/types/vote.type';
import { UserDataService } from '@services/data/user-data.service';
import { CAMP_COLORS, loudestSilentPairs, ringOrder } from '../interaction-analysis';
import { buildNameLookup } from '../interaction-relations';

/** More avatars than this are unreadable on a circle. */
const MAX_NODES = 60;
const HIGHLIGHTED_PAIRS = 6;
const NAME_LENGTH = 14;
/** Centre and ring radius in viewBox units. */
const CENTER = 500;
const RING = 330;
/** How far a link stays from the centre, 0 = runs through it. */
const BEND = 0.15;

type Node = {
   userId: string;
   comments: number;
   x: number;
   y: number;
   radius: number;
   campColor: string | null;
   label: { transform: string; anchor: 'start' | 'end' };
};

/** Who of the most active commenters never talked, as a circular graph. */
@Component({
   selector: 'regor-silent-graph',
   templateUrl: './silent-graph.component.html',
   styleUrl: './silent-graph.component.scss',
   imports: [NgTemplateOutlet, RouterLink],
})
export class SilentGraphComponent {
   private readonly userData = inject(UserDataService);

   public readonly group = input.required<SilentGroup>();
   public readonly camps = input<CampAnalysis | null>(null);

   protected readonly pinned = signal<string | null>(null);
   protected readonly pointed = signal<string | null>(null);

   protected readonly nodes = computed<Node[]>(() => {
      const { members, talked } = this.group();
      const shown = ringOrder(members.slice(0, MAX_NODES), talked);
      const camps = this.camps();
      const campOf = new Map(
         camps?.split ? camps.camps.flatMap((ids, camp) => ids.map((id) => [id, camp] as const)) : [],
      );
      const max = Math.max(...shown.map((m) => m.value));
      const largest = Math.min(30, ((2 * Math.PI * RING) / shown.length) * 0.42);
      return shown.map(({ userId, value }, index) => {
         const turn = index / shown.length - 0.25;
         const angle = 2 * Math.PI * turn;
         const x = CENTER + RING * Math.cos(angle);
         const y = CENTER + RING * Math.sin(angle);
         const radius = largest * (0.65 + 0.35 * Math.sqrt(value / max));
         // Names run outwards; on the left half they are turned around to stay upright.
         const right = Math.cos(angle) >= -1e-9;
         const rotate = turn * 360 + (right ? 0 : 180);
         const camp = campOf.get(userId);
         return {
            userId,
            comments: value,
            x,
            y,
            radius,
            campColor: camp === undefined ? null : CAMP_COLORS[camp],
            label: {
               transform: `translate(${x} ${y}) rotate(${rotate}) translate(${(right ? 1 : -1) * (radius + 12)} 0)`,
               anchor: right ? ('start' as const) : ('end' as const),
            },
         };
      });
   });

   private readonly byId = computed(() => new Map(this.nodes().map((n) => [n.userId, n])));

   protected readonly focus = computed(() => this.byId().get(this.pointed() ?? this.pinned() ?? '') ?? null);

   /** Every silent pair of the drawn nodes. */
   protected readonly web = computed(() => {
      const { talked } = this.group();
      const nodes = this.nodes();
      return nodes.flatMap((a, i) =>
         nodes
            .slice(i + 1)
            .filter((b) => !talked.get(a.userId)?.has(b.userId))
            .map((b) => ({ key: `${a.userId} ${b.userId}`, path: curve(a, b) })),
      );
   });
   /** A few lines can be strong; hundreds of them would run together. */
   protected readonly webOpacity = computed(() =>
      Math.min(0.6, Math.max(0.16, 5 / Math.sqrt(this.web().length || 1))),
   );

   protected readonly loudest = computed(() => {
      const { members, talked } = this.group();
      const byId = this.byId();
      return loudestSilentPairs(members.slice(0, MAX_NODES), talked, HIGHLIGHTED_PAIRS).map(([a, b]) => ({
         key: `${a.userId} ${b.userId}`,
         a: byId.get(a.userId)!,
         b: byId.get(b.userId)!,
         path: curve(byId.get(a.userId)!, byId.get(b.userId)!),
      }));
   });

   /** The focused node's links to all the others, and whether they are silent. */
   protected readonly links = computed(() => {
      const focus = this.focus();
      if (!focus) return [];
      const others = this.group().talked.get(focus.userId);
      return this.nodes()
         .filter((n) => n !== focus)
         .map((node) => ({ node, silent: !others?.has(node.userId), path: curve(focus, node) }));
   });

   protected readonly silentOfFocus = computed(() =>
      this.links()
         .filter((l) => l.silent)
         .map((l) => l.node)
         .sort((a, b) => b.comments - a.comments),
   );
   protected readonly talkedOfFocus = computed(() =>
      this.links()
         .filter((l) => !l.silent)
         .map((l) => l.node)
         .sort((a, b) => b.comments - a.comments),
   );
   /** Whom the focused one is linked with, for dimming the avatars. */
   protected readonly answered = computed(() => new Set(this.talkedOfFocus().map((n) => n.userId)));

   /** Over the whole group, also those not drawn. */
   protected readonly totals = computed(() => {
      const { members, talked } = this.group();
      const pairs = (members.length * (members.length - 1)) / 2;
      const replied = [...talked.values()].reduce((sum, others) => sum + others.size, 0) / 2;
      return { silent: pairs - replied, share: Math.round(((pairs - replied) / pairs) * 100) };
   });

   private readonly shownIds = computed(
      () =>
         this.nodes()
            .map((n) => n.userId)
            .sort(),
      { equal: (a, b) => a.join() === b.join() },
   );
   private readonly users = rxResource({
      params: () => this.shownIds(),
      stream: ({ params }) => this.userData.getBulkUserInfo(params).pipe(catchError(() => of([]))),
   });
   // The last known names stay while others load, so a live update does not flash IDs.
   private readonly names = linkedSignal<User[] | undefined, NameLookup>({
      source: () => (this.users.hasValue() ? this.users.value() : undefined),
      computation: (users, previous) => (users ? buildNameLookup(users) : (previous?.value ?? {})),
   });

   protected name(userId: string): string {
      return this.names()[userId]?.name ?? userId;
   }

   protected shortName(userId: string): string {
      const name = Array.from(this.name(userId));
      return name.length > NAME_LENGTH ? `${name.slice(0, NAME_LENGTH - 1).join('')}…` : name.join('');
   }

   protected initial(userId: string): string {
      return (Array.from(this.name(userId).trim())[0] ?? '?').toUpperCase();
   }

   protected picture(userId: string): string | null {
      const userName = this.names()[userId]?.userName;
      return userName ? `/avatars/${userName}.jpg` : null;
   }

   protected toggle(userId: string): void {
      // A second tap releases the node even while the pointer is still over it.
      const release = this.pinned() === userId;
      this.pinned.set(release ? null : userId);
      if (release) this.pointed.set(null);
   }

   protected clear(): void {
      this.pinned.set(null);
      this.pointed.set(null);
   }
}

function curve(a: Node, b: Node): string {
   const x = CENTER + ((a.x + b.x) / 2 - CENTER) * BEND;
   const y = CENTER + ((a.y + b.y) / 2 - CENTER) * BEND;
   return `M${a.x} ${a.y}Q${x} ${y} ${b.x} ${b.y}`;
}
