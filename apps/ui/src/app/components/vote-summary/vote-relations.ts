import { IForumVoteRelations } from '@app/interfaces';

/** A directed voter → author relation with up/down vote counts. */
export interface IVoteRelationEdge {
   from: string;
   to: string;
   up: number;
   down: number;
   total: number;
}

export interface IVoteRelationGraph {
   edges: IVoteRelationEdge[];
   /** Every distinct user id referenced by the kept edges. */
   nodeIds: string[];
   /** Summed incident weight per node id (for sizing). */
   weightById: Record<string, number>;
}

/** Keep the chart legible — only the strongest relations are drawn. */
const MAX_EDGES = 350;

export type VoteFilter = 'all' | 'up' | 'down';

/**
 * Flattens the forum-relations maps into a capped, ranked directed edge list
 * shared by the 2D network chart and the 3D mesh. `filter` restricts it to
 * upvote-only or downvote-only relations.
 */
export function buildForumRelationGraph(
   relations: IForumVoteRelations | null,
   filter: VoteFilter = 'all',
): IVoteRelationGraph {
   if (!relations) {
      return { edges: [], nodeIds: [], weightById: {} };
   }

   const byPair = new Map<string, IVoteRelationEdge>();
   const absorb = (source: Record<string, Record<string, number>>, kind: 'up' | 'down') => {
      for (const voter of Object.keys(source ?? {})) {
         const authors = source[voter] ?? {};
         for (const author of Object.keys(authors)) {
            const weight = authors[author] ?? 0;
            if (weight <= 0 || voter === author) {
               continue;
            }
            const key = `${voter}\u0000${author}`;
            let edge = byPair.get(key);
            if (!edge) {
               edge = { from: voter, to: author, up: 0, down: 0, total: 0 };
               byPair.set(key, edge);
            }
            edge[kind] += weight;
            edge.total += weight;
         }
      }
   };
   if (filter !== 'down') {
      absorb(relations.upvotesByVoter, 'up');
   }
   if (filter !== 'up') {
      absorb(relations.downvotesByVoter, 'down');
   }

   const edges = Array.from(byPair.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, MAX_EDGES);

   const weightById: Record<string, number> = {};
   for (const edge of edges) {
      weightById[edge.from] = (weightById[edge.from] ?? 0) + edge.total;
      weightById[edge.to] = (weightById[edge.to] ?? 0) + edge.total;
   }

   return { edges, nodeIds: Object.keys(weightById), weightById };
}
