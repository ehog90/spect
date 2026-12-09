import { ChronologyRow, Comment, CommentChronology, SiblingOrder } from '@app/types/comment.type';
import { Vote } from '@app/types/vote.type';

const commentTime = (comment: Comment) => new Date(comment.commentBody.time).getTime();

function replaceAt(nodes: CommentChronology[], index: number, node: CommentChronology): CommentChronology[] {
   const next = nodes.slice();
   next[index] = node;
   return next;
}

/**
 * Adds the node where it belongs in a list sorted by time, in either direction. A live comment is the newest one, so
 * the scan starts at the end the newest comments go to.
 */
function insertByTime(nodes: CommentChronology[], node: CommentChronology, order: SiblingOrder): CommentChronology[] {
   const time = commentTime(node.comment);
   let index: number;
   if (order === 'asc') {
      index = nodes.length;
      while (index > 0 && commentTime(nodes[index - 1].comment) > time) {
         index--;
      }
   } else {
      index = 0;
      while (index < nodes.length && commentTime(nodes[index].comment) > time) {
         index++;
      }
   }
   return [...nodes.slice(0, index), node, ...nodes.slice(index)];
}

/** Which way a list of siblings is sorted by time. `null` when it cannot be told: fewer than two, or equal times. */
export function detectOrder(nodes: CommentChronology[]): SiblingOrder | null {
   if (nodes.length < 2) {
      return null;
   }
   const difference = commentTime(nodes[0].comment) - commentTime(nodes[nodes.length - 1].comment);
   if (difference === 0) {
      return null;
   }
   return difference < 0 ? 'asc' : 'desc';
}

/** The order of replies, read from the first comment in the tree that has at least two. */
export function detectReplyOrder(nodes: CommentChronology[]): SiblingOrder | null {
   for (const node of nodes) {
      const order = detectOrder(node.children) ?? detectReplyOrder(node.children);
      if (order) {
         return order;
      }
   }
   return null;
}

/**
 * Whether a new top-level comment can be placed among the roots loaded so far. Newest-first lists start with the
 * newest comment, so it fits whenever the first page is there. Oldest-first lists end with it, which is on the last page.
 */
export function fitsLoadedRoots(nodes: CommentChronology[], comment: Comment, order: SiblingOrder): boolean {
   if (nodes.length === 0) {
      return true;
   }
   return order === 'desc' && commentTime(comment) >= commentTime(nodes[nodes.length - 1].comment);
}

/** Adds a new top-level comment. Returns a new tree and leaves the input untouched. */
export function insertChronologyRoot(
   nodes: CommentChronology[],
   comment: Comment,
   order: SiblingOrder,
): CommentChronology[] {
   return insertByTime(nodes, { comment, children: [], level: 0 }, order);
}

/** Adds a reply under its parent. Returns `null` when the parent is not in the tree. */
export function insertChronologyReply(
   nodes: CommentChronology[],
   parentId: string,
   comment: Comment,
   order: SiblingOrder,
): CommentChronology[] | null {
   for (let index = 0; index < nodes.length; index++) {
      const node = nodes[index];
      if (node.comment.commentBody.disqusId === parentId) {
         const child: CommentChronology = { comment, children: [], level: node.level + 1 };
         return replaceAt(nodes, index, { ...node, children: insertByTime(node.children, child, order) });
      }
      const children = insertChronologyReply(node.children, parentId, comment, order);
      if (children) {
         return replaceAt(nodes, index, { ...node, children });
      }
   }
   return null;
}

/**
 * Rewrites the comments named in `patches` without touching the rest. Changed branches are copied, so signal inputs
 * see new references. Returns the same array when nothing matched.
 */
export function patchChronologyComments(
   nodes: CommentChronology[],
   patches: ReadonlyMap<string, (comment: Comment) => Comment>,
): CommentChronology[] {
   let changed = false;
   const next = nodes.map((node) => {
      const children = patchChronologyComments(node.children, patches);
      const patch = patches.get(node.comment.commentBody.disqusId);
      if (!patch && children === node.children) {
         return node;
      }
      changed = true;
      return { ...node, comment: patch ? patch(node.comment) : node.comment, children };
   });
   return changed ? next : nodes;
}

/** Applies one vote: the voter is removed from both lists first, so changing or retracting (0) a vote works too. */
export function applyVote(comment: Comment, vote: Vote): Comment {
   const voter = vote.voterUserId;
   const upvotes = (comment.votesData?.upvotes ?? []).filter((id) => id !== voter);
   const downvotes = (comment.votesData?.downvotes ?? []).filter((id) => id !== voter);
   if (vote.vote === 1) {
      upvotes.push(voter);
   } else if (vote.vote === -1) {
      downvotes.push(voter);
   }
   return { ...comment, votesData: { upvotes, downvotes } };
}

/**
 * Flattens a reply tree into render order, with the structure needed to draw tree connectors.
 * Duplicate comments (same `disqusId`) are dropped before siblings are counted.
 */
export function flattenChronology(nodes: CommentChronology[]): ChronologyRow[] {
   const rows: ChronologyRow[] = [];
   const parents: number[] = [];
   const lastChild = new Map<number, number>();
   const seen = new Set<string>();

   const walk = (children: CommentChronology[], depth: number, parent: number) => {
      for (const node of children) {
         const key = node.comment.commentBody.disqusId;
         if (seen.has(key)) {
            continue;
         }
         seen.add(key);
         const index = rows.length;
         rows.push({ key, comment: node.comment, depth, trail: [], isLast: true, replyCount: 0 });
         parents.push(parent);
         lastChild.set(parent, index);
         walk(node.children, depth + 1, index);
      }
   };
   walk(nodes, 0, -1);

   // Pre-order guarantees that the latest row seen at depth k is the ancestor of the current row.
   const hasLaterSibling: boolean[] = [];
   rows.forEach((row, index) => {
      row.isLast = lastChild.get(parents[index]) === index;
      row.trail = hasLaterSibling.slice(1, row.depth);
      hasLaterSibling[row.depth] = !row.isLast;
   });

   // Descendants always have larger indices, so walking backwards sees a row's subtree before the row.
   for (let index = rows.length - 1; index >= 0; index--) {
      const parent = parents[index];
      if (parent >= 0) {
         rows[parent].replyCount += 1 + rows[index].replyCount;
      }
   }
   return rows;
}

/** Lowercases and strips diacritics so that e.g. "ő" matches "o" (Hungarian-friendly search). */
export function normalizeSearchText(value: string): string {
   return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function commentSearchText(comment: Comment): string {
   const { author, message } = comment.commentBody;
   return normalizeSearchText(`${author.displayName} ${author.userName} ${message.raw}`);
}

const SINGLE_LETTER = /^[\p{L}\p{N}]$/u;

/**
 * Text spelled out one character per line, e.g. "P\nÉ\nN\nZ" becomes "penz". Blank lines are ignored, any other line
 * ends a run, and a run needs at least two characters. Separate runs are joined with a newline so a query can not
 * match across them.
 */
export function verticalSearchText(comment: Comment): string {
   const runs: string[] = [];
   let run: string[] = [];
   const flush = () => {
      if (run.length >= 2) {
         runs.push(run.join(''));
      }
      run = [];
   };

   for (const line of comment.commentBody.message.raw.split(/\r?\n/)) {
      const text = line.trim().normalize('NFC');
      if (text.length === 0) {
         continue;
      }
      if (SINGLE_LETTER.test(text)) {
         run.push(text);
      } else {
         flush();
      }
   }
   flush();
   return normalizeSearchText(runs.join('\n'));
}
