import { NameLookup, User } from '@app/types/user.type';
import { ForumVoteRelations } from '@app/types/vote.type';

/** A directed actor → recipient relation with up/down vote and reply counts. */
export type VoteRelationEdge = {
   from: string;
   to: string;
   up: number;
   down: number;
   reply: number;
   total: number;
};

export type VoteRelationGraph = {
   edges: VoteRelationEdge[];
   /** Every distinct user id referenced by the kept edges. */
   nodeIds: string[];
   /** Summed incident weight per node id (for sizing). */
   weightById: Record<string, number>;
};

/**
 * Default and bounds for how many of the strongest relations are drawn.
 * Exposed so the store default, the slider range and the graph builder stay
 * in sync. Higher values show dramatically more connections and profiles at
 * the cost of a heavier force-layout pass.
 */
export const DEFAULT_MAX_EDGES = 2000;
export const MIN_MAX_EDGES = 200;
export const MAX_MAX_EDGES = 12000;

/**
 * Default and bounds for the live-replay trailing window (minutes). Kept here
 * so the store default, the replay slider range and the component stay in sync.
 * Modest by default — a long window on a busy/all-forums query is large.
 */
export const DEFAULT_REPLAY_MINUTES = 1440;
export const MIN_REPLAY_MINUTES = 60;
export const MAX_REPLAY_MINUTES = 1440;

export type VoteFilter = {
   up: boolean;
   down: boolean;
   reply: boolean;
};

const ALL_FILTER: VoteFilter = { up: true, down: true, reply: true };

/**
 * Flattens the forum-relations maps into a capped, ranked directed edge list
 * shared by the 2D network chart and the 3D mesh. Each field in `filter`
 * independently enables or disables that edge type. `maxEdges` caps how many
 * of the strongest relations survive (and so, indirectly, the profile count).
 */
export function buildForumRelationGraph(
   relations: ForumVoteRelations | null,
   filter: VoteFilter = ALL_FILTER,
   maxEdges: number = DEFAULT_MAX_EDGES,
): VoteRelationGraph {
   if (!relations) {
      return { edges: [], nodeIds: [], weightById: {} };
   }

   const byPair = new Map<string, VoteRelationEdge>();
   const absorb = (source: Record<string, Record<string, number>>, kind: 'up' | 'down' | 'reply') => {
      for (const voter of Object.keys(source ?? {})) {
         const authors = source[voter] ?? {};
         for (const author of Object.keys(authors)) {
            const weight = authors[author] ?? 0;
            if (weight <= 0) {
               continue;
            }
            // Self-loops are valid for replies; skip them for votes
            if (kind !== 'reply' && voter === author) {
               continue;
            }
            const key = `${voter}\u0000${author}`;
            let edge = byPair.get(key);
            if (!edge) {
               edge = { from: voter, to: author, up: 0, down: 0, reply: 0, total: 0 };
               byPair.set(key, edge);
            }
            edge[kind] += weight;
            edge.total += weight;
         }
      }
   };
   if (filter.up) {
      absorb(relations.upvotesByVoter, 'up');
   }
   if (filter.down) {
      absorb(relations.downvotesByVoter, 'down');
   }
   if (filter.reply) {
      absorb(relations.repliesByReplier ?? {}, 'reply');
   }

   const edges = Array.from(byPair.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, Math.max(1, Math.floor(maxEdges)));

   const weightById: Record<string, number> = {};
   for (const edge of edges) {
      weightById[edge.from] = (weightById[edge.from] ?? 0) + edge.total;
      weightById[edge.to] = (weightById[edge.to] ?? 0) + edge.total;
   }

   return { edges, nodeIds: Object.keys(weightById), weightById };
}

/** Display name (custom name first) and avatar username per user id, as the interaction charts label nodes. */
export function buildNameLookup(users: User[] | null | undefined): NameLookup {
   const lookup: NameLookup = {};
   for (const user of users ?? []) {
      lookup[user.userId] = {
         name:
            user.customName ||
            user.lastKnownNames?.displayName ||
            user.lastKnownNames?.userName ||
            user.userId,
         userName: user.lastKnownNames?.userName ?? '',
      };
   }
   return lookup;
}
