import { TimelineEvent } from '@app/types/timeline.type';
import {
   CampAnalysis,
   EngagementBucket,
   Escalation,
   EscalationBar,
   InteractionData,
   InteractionRoles,
   RelationMaps,
   RoleMember,
   SilentGroup,
} from '@app/types/vote.type';

/** The votes exchanged by two users, either direction. */
type VotePair = { a: number; b: number; up: number; down: number };

type Link = { to: number; weight: number };

/** Upvotes minus downvotes between two users. */
type SignedEdge = { a: number; b: number; weight: number };

/** A camp smaller than this is a few people being piled on, not a side. */
const MIN_CAMP_SIZE = 3;
const MIN_ACROSS_DOWNVOTES = 5;
const MIN_ACROSS_DOWN_SHARE = 0.6;
const MAX_WITHIN_DOWN_SHARE = 0.25;
const RANDOM_STARTS = 8;
/** Sparse votes split well by chance too: the real ones must fit this much better than shuffled ones. */
const MAX_MISFIT_VS_CHANCE = 0.6;
const CHANCE_SAMPLES = 8;

const ROLE_SIZE = 5;
const ROLE_MIN = 3;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const BAR_STEPS = [10 * MINUTE, 30 * MINUTE, HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, 24 * HOUR];
const MAX_BARS = 48;
const MIN_HOT_VOTES = 5;
const MIN_HOT_DOWNVOTES = 3;

/** The two camps of the 3D views, the larger one first; matched by the insights panel. */
export const CAMP_COLORS = ['#4e79a7', '#f28e2b'];

/**
 * Splits the voters of the main conflict into two camps so that as many upvotes as possible stay within a camp and
 * as many downvotes as possible cross between them. Replies are ignored, they can mean agreement or argument.
 */
export function findCamps(data: RelationMaps): CampAnalysis {
   const { ids, pairs } = votePairs(data);
   const received = receivedDownvotes(data);
   const [userId, downvotes] = [...received].sort((x, y) => y[1] - x[1])[0] ?? ['', 0];
   const result: CampAnalysis = {
      camps: [[], []],
      split: false,
      fit: 0,
      withinDownShare: 0,
      acrossDownShare: 0,
      totalDownvotes: pairs.reduce((sum, p) => sum + p.down, 0),
      mostDownvoted: downvotes ? { userId, downvotes } : null,
   };
   if (result.totalDownvotes === 0) {
      return result;
   }

   const edges = pairs
      .filter((p) => p.up !== p.down)
      .map(({ a, b, up, down }) => ({ a, b, weight: up - down }));
   const links = linksOf(ids.length, edges);
   const members = mainConflict(links, pairs);
   const side = assignSides(links, members);

   // Balanced between the sides: belongs to neither.
   const camps: [number[], number[]] = [[], []];
   for (const v of members) {
      if (field(links, side, v) * side[v] > 0) camps[side[v] > 0 ? 0 : 1].push(v);
   }
   camps.sort((a, b) => b.length - a.length);
   const campOf = new Map<number, number>();
   camps.forEach((camp, index) => camp.forEach((v) => campOf.set(v, index)));

   let withinUp = 0;
   let withinDown = 0;
   let acrossUp = 0;
   let acrossDown = 0;
   const activity = new Float64Array(ids.length);
   for (const { a, b, up, down } of pairs) {
      const campA = campOf.get(a);
      const campB = campOf.get(b);
      if (campA === undefined || campB === undefined) continue;
      activity[a] += up + down;
      activity[b] += up + down;
      if (campA === campB) {
         withinUp += up;
         withinDown += down;
      } else {
         acrossUp += up;
         acrossDown += down;
      }
   }
   const votes = withinUp + withinDown + acrossUp + acrossDown;
   result.fit = votes ? (withinUp + acrossDown) / votes : 0;
   result.withinDownShare = share(withinDown, withinUp + withinDown);
   result.acrossDownShare = share(acrossDown, acrossUp + acrossDown);
   result.camps = camps.map((camp) => camp.sort((a, b) => activity[b] - activity[a]).map((v) => ids[v])) as [
      string[],
      string[],
   ];
   result.split =
      camps[1].length >= MIN_CAMP_SIZE &&
      acrossDown >= MIN_ACROSS_DOWNVOTES &&
      result.acrossDownShare >= MIN_ACROSS_DOWN_SHARE &&
      result.withinDownShare <= MAX_WITHIN_DOWN_SHARE &&
      beatsChance(ids.length, edges, members, side);
   return result;
}

export function findRoles(data: InteractionData): InteractionRoles {
   const replies = sumByTarget(data.repliesByReplier, true);
   const up = sumByTarget(data.upvotesByVoter);
   const down = sumByTarget(data.downvotesByVoter);
   const top = (members: RoleMember[]) =>
      members.sort((a, b) => b.value - a.value || a.userId.localeCompare(b.userId)).slice(0, ROLE_SIZE);
   const ranked = (map: Map<string, number>, keep: (userId: string) => boolean = () => true) =>
      top(
         [...map]
            .filter(([userId, value]) => value >= ROLE_MIN && keep(userId))
            .map(([userId, value]) => ({ userId, value })),
      );

   let voters: RoleMember[] | null = null;
   const comments = data.commentsByUser;
   if (comments) {
      const cast = new Map<string, number>();
      for (const map of [data.upvotesByVoter, data.downvotesByVoter]) {
         for (const [voter, targets] of Object.entries(map)) {
            const total = Object.values(targets).reduce((sum, n) => sum + n, 0);
            cast.set(voter, (cast.get(voter) ?? 0) + total);
         }
      }
      voters = [...cast]
         .filter(([userId]) => !comments[userId])
         .map(([userId, value]) => ({ userId, value }));
   }

   return {
      magnets: ranked(replies),
      provocateurs: ranked(down, (userId) => down.get(userId)! >= (up.get(userId) ?? 0)),
      voterCount: voters?.length ?? 0,
      voters: voters && top(voters),
   };
}

/**
 * The most active half of the commenters and who talked with whom within it; everyone else in it never did. Null
 * when the half is too small to compare.
 */
export function findSilent(data: InteractionData): SilentGroup | null {
   const ranked = Object.entries(data.commentsByUser ?? {}).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
   );
   const members = ranked
      .slice(0, Math.ceil(ranked.length / 2))
      .map(([userId, value]) => ({ userId, value }));
   if (members.length < 2) {
      return null;
   }
   // Who did talk is kept: listing everyone who did not is too much for a busy forum.
   const inGroup = new Set(members.map((m) => m.userId));
   const talked = new Map<string, Set<string>>();
   const link = (from: string, to: string) => {
      const others = talked.get(from);
      if (others) others.add(to);
      else talked.set(from, new Set([to]));
   };
   for (const [from, targets] of Object.entries(data.repliesByReplier)) {
      for (const to of Object.keys(targets)) {
         if (from === to || !inGroup.has(from) || !inGroup.has(to)) continue;
         link(from, to);
         link(to, from);
      }
   }
   return { commenters: ranked.length, members, talked };
}

/**
 * Orders the members of a circular graph so that those who talked sit next to each other and the silent pairs
 * reach across.
 */
export function ringOrder(members: RoleMember[], talked: SilentGroup['talked']): RoleMember[] {
   const rest = [...members];
   const order = rest.splice(0, 1);
   while (rest.length) {
      const others = talked.get(order.at(-1)!.userId);
      const next = others ? rest.findIndex((m) => others.has(m.userId)) : -1;
      order.push(...rest.splice(Math.max(0, next), 1));
   }
   return order;
}

/** The silent pairs of the most active ones: the quieter of the two counts first, nobody more than twice. */
export function loudestSilentPairs(
   members: RoleMember[],
   talked: SilentGroup['talked'],
   limit: number,
): [RoleMember, RoleMember][] {
   const listed = new Map<string, number>();
   const pairs: [RoleMember, RoleMember][] = [];
   // `members` come most active first, so walking the later one of a pair finds the loudest pairs first.
   for (let i = 1; i < members.length && pairs.length < limit; i++) {
      for (let j = 0; j < i && pairs.length < limit; j++) {
         const pair: [RoleMember, RoleMember] = [members[j], members[i]];
         if (talked.get(pair[0].userId)?.has(pair[1].userId)) continue;
         if (pair.some((m) => listed.get(m.userId) === 2)) continue;
         pair.forEach((m) => listed.set(m.userId, (listed.get(m.userId) ?? 0) + 1));
         pairs.push(pair);
      }
   }
   return pairs;
}

/** The votes over time, with the stretches where the share of downvotes stands out. */
export function findEscalation(data: InteractionData): Escalation | null {
   const activity = (data.activity ?? []).map((b) => ({ ...b, time: Date.parse(b.bucket) }));
   if (activity.length === 0) {
      return null;
   }
   const first = activity.reduce((min, b) => Math.min(min, b.time), Infinity);
   const last = activity.reduce((max, b) => Math.max(max, b.time), -Infinity);
   const span = (step: number) => Math.floor(last / step) - Math.floor(first / step) + 1;
   let step = BAR_STEPS.find((s) => span(s) <= MAX_BARS) ?? BAR_STEPS.at(-1)!;
   while (span(step) > MAX_BARS) step += BAR_STEPS.at(-1)!;

   const start = Math.floor(first / step);
   const bars: EscalationBar[] = Array.from({ length: span(step) }, (_, i) => ({
      start: (start + i) * step,
      upvotes: 0,
      downvotes: 0,
      comments: 0,
      hot: false,
   }));
   for (const bucket of activity) {
      const bar = bars[Math.floor(bucket.time / step) - start];
      bar.upvotes += bucket.upvotes;
      bar.downvotes += bucket.downvotes;
      bar.comments += bucket.comments;
   }

   const totalDown = bars.reduce((sum, b) => sum + b.downvotes, 0);
   const totalVotes = bars.reduce((sum, b) => sum + b.upvotes + b.downvotes, 0);
   const downShare = share(totalDown, totalVotes);
   const threshold = Math.max(downShare * 1.5, downShare + 0.1);
   for (const bar of bars) {
      const votes = bar.upvotes + bar.downvotes;
      bar.hot =
         votes >= MIN_HOT_VOTES && bar.downvotes >= MIN_HOT_DOWNVOTES && bar.downvotes / votes >= threshold;
   }

   let flashpoint: Escalation['flashpoint'] = null;
   let mostDown = 0;
   for (let i = 0; i < bars.length; i++) {
      if (!bars[i].hot) continue;
      let end = i;
      while (bars[end + 1]?.hot) end++;
      const run = bars.slice(i, end + 1);
      const down = run.reduce((sum, b) => sum + b.downvotes, 0);
      if (down > mostDown) {
         mostDown = down;
         const from = run[0].start;
         const to = run.at(-1)!.start + step;
         flashpoint = {
            from,
            to,
            downShare: down / run.reduce((sum, b) => sum + b.upvotes + b.downvotes, 0),
            // At the very beginning everybody is new.
            arrivals:
               i === 0
                  ? []
                  : Object.entries(data.firstSeen ?? {})
                       .filter(([, time]) => Date.parse(time) >= from && Date.parse(time) < to)
                       .map(([userId]) => userId),
         };
      }
      i = end;
   }
   return { bars, step, downShare, flashpoint };
}

/** The analysis input of the replayed window. */
export function timelineInteractionData(events: TimelineEvent[]): InteractionData {
   const data = {
      upvotesByVoter: {} as Record<string, Record<string, number>>,
      downvotesByVoter: {} as Record<string, Record<string, number>>,
      repliesByReplier: {} as Record<string, Record<string, number>>,
      commentsByUser: {} as Record<string, number>,
   };
   const add = (map: Record<string, Record<string, number>>, from: string, to: string) => {
      const targets = (map[from] ??= {});
      targets[to] = (targets[to] ?? 0) + 1;
   };
   const buckets = new Map<number, EngagementBucket>();
   for (const event of events) {
      const time = Math.floor(Date.parse(event.time) / (10 * MINUTE)) * 10 * MINUTE;
      let bucket = buckets.get(time);
      if (!bucket) {
         bucket = { bucket: new Date(time).toISOString(), comments: 0, upvotes: 0, downvotes: 0 };
         buckets.set(time, bucket);
      }
      if (event.type === 'vote') {
         const up = event.vote > 0;
         bucket[up ? 'upvotes' : 'downvotes']++;
         add(up ? data.upvotesByVoter : data.downvotesByVoter, event.voterUserId, event.recipientUserId);
      } else {
         bucket.comments++;
         data.commentsByUser[event.authorUserId] = (data.commentsByUser[event.authorUserId] ?? 0) + 1;
         if (event.type === 'reply' && event.recipientUserId) {
            add(data.repliesByReplier, event.authorUserId, event.recipientUserId);
         }
      }
   }
   return { ...data, activity: [...buckets.values()] };
}

const share = (part: number, whole: number) => (whole ? part / whole : 0);

function votePairs(data: RelationMaps): { ids: string[]; pairs: VotePair[] } {
   const ids: string[] = [];
   const indexOf = new Map<string, number>();
   const index = (id: string) => {
      let i = indexOf.get(id);
      if (i === undefined) {
         i = ids.push(id) - 1;
         indexOf.set(id, i);
      }
      return i;
   };
   const pairs = new Map<string, VotePair>();
   for (const kind of ['up', 'down'] as const) {
      const map = kind === 'up' ? data.upvotesByVoter : data.downvotesByVoter;
      for (const [voter, targets] of Object.entries(map ?? {})) {
         for (const [target, count] of Object.entries(targets)) {
            if (voter === target || count <= 0) continue;
            const i = index(voter);
            const j = index(target);
            const a = Math.min(i, j);
            const b = Math.max(i, j);
            const key = `${a}:${b}`;
            let pair = pairs.get(key);
            if (!pair) {
               pair = { a, b, up: 0, down: 0 };
               pairs.set(key, pair);
            }
            pair[kind] += count;
         }
      }
   }
   return { ids, pairs: [...pairs.values()] };
}

function receivedDownvotes(data: RelationMaps): Map<string, number> {
   return sumByTarget(data.downvotesByVoter, true);
}

/** Incoming total per user, self-relations left out when asked. */
function sumByTarget(
   map: Record<string, Record<string, number>> | undefined,
   skipSelf = false,
): Map<string, number> {
   const sums = new Map<string, number>();
   for (const [from, targets] of Object.entries(map ?? {})) {
      for (const [to, count] of Object.entries(targets)) {
         if (skipSelf && from === to) continue;
         sums.set(to, (sums.get(to) ?? 0) + count);
      }
   }
   return sums;
}

/** The connected component holding the most downvotes: camps only compare between users linked by votes. */
function mainConflict(links: Link[][], pairs: VotePair[]): number[] {
   const component = new Int32Array(links.length).fill(-1);
   const components: number[][] = [];
   for (let root = 0; root < links.length; root++) {
      if (component[root] >= 0) continue;
      const members = [root];
      component[root] = components.length;
      for (let head = 0; head < members.length; head++) {
         for (const { to } of links[members[head]]) {
            if (component[to] >= 0) continue;
            component[to] = components.length;
            members.push(to);
         }
      }
      components.push(members);
   }
   const downvotes = new Float64Array(components.length);
   for (const { a, b, down } of pairs) {
      if (component[a] === component[b]) downvotes[component[a]] += down;
   }
   return components[downvotes.indexOf(Math.max(...downvotes))] ?? [];
}

const field = (links: Link[][], side: Int8Array, v: number) =>
   links[v].reduce((sum, { to, weight }) => sum + weight * side[to], 0);

function linksOf(n: number, edges: SignedEdge[]): Link[][] {
   const links: Link[][] = Array.from({ length: n }, () => []);
   for (const { a, b, weight } of edges) {
      links[a].push({ to: b, weight });
      links[b].push({ to: a, weight });
   }
   return links;
}

/** Vote weight contradicting the sides: downvotes within one, upvotes across. */
const misfit = (edges: SignedEdge[], side: Int8Array) =>
   edges.reduce((sum, { a, b, weight }) => sum + Math.max(0, -weight * side[a] * side[b]), 0);

/**
 * Whether the sides fit the votes much better than the best sides of the same network with the votes shuffled
 * over its connections.
 */
function beatsChance(n: number, edges: SignedEdge[], members: number[], side: Int8Array): boolean {
   const inConflict = new Set(members);
   const conflict = edges.filter((e) => inConflict.has(e.a));
   const observed = misfit(conflict, side);
   const random = mulberry32(13);
   const weights = conflict.map((e) => e.weight);
   let chance = 0;
   for (let sample = 0; sample < CHANCE_SAMPLES; sample++) {
      for (let i = weights.length - 1; i > 0; i--) {
         const j = Math.floor(random() * (i + 1));
         [weights[i], weights[j]] = [weights[j], weights[i]];
      }
      const shuffled = conflict.map(({ a, b }, i) => ({ a, b, weight: weights[i] }));
      const misfitByChance = misfit(shuffled, assignSides(linksOf(n, shuffled), members));
      if (misfitByChance <= observed) return false;
      chance += misfitByChance;
   }
   return observed <= (MAX_MISFIT_VS_CHANCE * chance) / CHANCE_SAMPLES;
}

/**
 * Maximizes the signed agreement Σ weight·side·side: local search from the spectral solution and from seeded random
 * starts, best one kept, so the result is stable for the same votes.
 */
function assignSides(links: Link[][], members: number[]): Int8Array {
   const random = mulberry32(42);
   const starts = [
      new Int8Array(links.length).fill(1),
      spectralSides(links, members),
      ...Array.from({ length: RANDOM_STARTS }, () =>
         Int8Array.from({ length: links.length }, () => (random() < 0.5 ? -1 : 1)),
      ),
   ];
   let best = starts[0];
   let bestScore = -Infinity;
   for (const side of starts) {
      for (let pass = 0, moved = true; moved && pass < 50; pass++) {
         moved = false;
         for (const v of members) {
            if (field(links, side, v) * side[v] < 0) {
               side[v] = -side[v];
               moved = true;
            }
         }
      }
      const score = members.reduce((sum, v) => sum + field(links, side, v) * side[v], 0);
      if (score > bestScore) {
         best = side;
         bestScore = score;
      }
   }
   return best;
}

/** Signs of the leading eigenvector of the signed adjacency matrix, by shifted power iteration. */
function spectralSides(links: Link[][], members: number[]): Int8Array {
   const random = mulberry32(7);
   const shift = members.reduce(
      (max, v) =>
         Math.max(
            max,
            links[v].reduce((sum, l) => sum + Math.abs(l.weight), 0),
         ),
      0,
   );
   let vector = new Float64Array(links.length);
   for (const v of members) vector[v] = random() - 0.5;
   for (let iteration = 0; iteration < 60; iteration++) {
      const next = new Float64Array(links.length);
      let norm = 0;
      for (const v of members) {
         let value = shift * vector[v];
         for (const { to, weight } of links[v]) value += weight * vector[to];
         next[v] = value;
         norm += value * value;
      }
      norm = Math.sqrt(norm) || 1;
      for (const v of members) next[v] /= norm;
      vector = next;
   }
   return Int8Array.from(vector, (value) => (value < 0 ? -1 : 1));
}

function mulberry32(seed: number): () => number {
   let a = seed;
   return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
   };
}
