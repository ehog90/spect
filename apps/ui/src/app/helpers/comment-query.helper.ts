import type { CommentTextQuery } from '@app/types/comment.type';
import type {
   QueryBuilderCondition,
   QueryBuilderGroup,
   QueryBuilderOperator,
   QueryBuilderRow,
} from '@app/types/search.type';

/** The server's limits (`CommentTextQuery` in `SpectBackend.Core`). */
export const QUERY_TEXT_MIN_LENGTH = 2;
export const QUERY_TEXT_MAX_LENGTH = 100;
export const QUERY_MAX_TEXTS = 20;
export const QUERY_MAX_NODES = 100;
export const QUERY_MAX_DEPTH = 6;

export type SimpleTextQuery = {
   texts: string[];
   op: 'AND' | 'OR';
};

/** Keywords of the textbox as a query: one `contains`, or an `and` / `or` of them; `null` without keywords. */
export function simpleQuery(texts: readonly string[], op: 'AND' | 'OR'): CommentTextQuery | null {
   const nodes = texts.filter((text) => text.trim()).map((text) => ({ contains: text }));
   if (nodes.length === 0) return null;
   if (nodes.length === 1) return nodes[0];
   return op === 'OR' ? { or: nodes } : { and: nodes };
}

/** The query as textbox keywords, when it fits there (no `not`, no nesting); otherwise `null`. */
export function asSimpleQuery(query: CommentTextQuery | null | undefined): SimpleTextQuery | null {
   if (!query) return null;
   if ('contains' in query) return { texts: [query.contains], op: 'AND' };
   if ('not' in query) return null;
   const list = 'and' in query ? query.and : query.or;
   const texts: string[] = [];
   for (const node of list) {
      if (!('contains' in node)) return null;
      texts.push(node.contains);
   }
   return texts.length > 0 ? { texts, op: 'and' in query ? 'AND' : 'OR' } : null;
}

/** Texts that the matching comments contain (under an even number of `not`s): the ones worth highlighting. */
export function positiveTexts(query: CommentTextQuery | null | undefined): string[] {
   const found: string[] = [];
   const walk = (node: CommentTextQuery, negated: boolean): void => {
      if ('contains' in node) {
         if (!negated && !found.includes(node.contains)) found.push(node.contains);
      } else if ('not' in node) {
         walk(node.not, !negated);
      } else {
         ('and' in node ? node.and : node.or).forEach((child) => walk(child, negated));
      }
   };
   if (query) walk(query, false);
   return found;
}

/** A multi-line text (such as the vertical "É S Z") on one line, its line breaks read as spaces. */
export function flattenText(value: string): string {
   return value.replace(/\s+/g, ' ').trim();
}

/** A short, human-readable form, such as `(adó VAGY járulék) ÉS NEM nyugdíj`. */
export function describeQuery(query: CommentTextQuery | null | undefined): string {
   if (!query) return '';
   const text = (value: string): string => {
      const flat = flattenText(value);
      return /\s/.test(flat) || flat === '' ? `„${flat}”` : flat;
   };
   const describe = (node: CommentTextQuery, nested: boolean): string => {
      if ('contains' in node) return text(node.contains);
      if ('not' in node) return `NEM ${describe(node.not, true)}`;
      const list = 'and' in node ? node.and : node.or;
      if (list.length === 1) return describe(list[0], nested);
      const joined = list.map((child) => describe(child, true)).join('and' in node ? ' ÉS ' : ' VAGY ');
      return nested ? `(${joined})` : joined;
   };
   return describe(query, false);
}

// #region Builder tree

let nextRowId = 1;

export function newCondition(text = '', negated = false): QueryBuilderCondition {
   return { kind: 'condition', id: nextRowId++, negated, text };
}

export function newGroup(
   op: QueryBuilderOperator = 'and',
   rows: QueryBuilderRow[] = [newCondition()],
): QueryBuilderGroup {
   return { kind: 'group', id: nextRowId++, negated: false, op, rows };
}

/** The query as a tree of rows, with double negations removed; shown by the query view and edited in the modal. */
export function toRow(node: CommentTextQuery, negated = false): QueryBuilderRow {
   if ('not' in node) return toRow(node.not, !negated);
   if ('contains' in node) return newCondition(node.contains, negated);
   const op: QueryBuilderOperator = 'and' in node ? 'and' : 'or';
   const list = 'and' in node ? node.and : node.or;
   return {
      ...newGroup(
         op,
         list.map((child) => toRow(child)),
      ),
      negated,
   };
}

/** The modal's tree of a query; the root is always a group. */
export function queryToGroup(query: CommentTextQuery | null | undefined): QueryBuilderGroup {
   if (!query) return newGroup();
   const row = toRow(query);
   return row.kind === 'group' ? row : newGroup('and', [row]);
}

function rowToQuery(row: QueryBuilderRow): CommentTextQuery {
   let inner: CommentTextQuery;
   if (row.kind === 'condition') {
      inner = { contains: row.text.trim() };
   } else {
      const children = row.rows.map(rowToQuery);
      // A group of one row is that row; the server normalises anyway.
      inner = children.length === 1 ? children[0] : row.op === 'and' ? { and: children } : { or: children };
   }
   return row.negated ? { not: inner } : inner;
}

/** The root has no text at all: only conditions left blank, or no rows. */
export function isEmptyGroup(root: QueryBuilderGroup): boolean {
   return root.rows.every((row) => row.kind === 'condition' && !row.text.trim());
}

/** The query the tree builds; `null` for an empty root, which means no text condition. */
export function groupToQuery(group: QueryBuilderGroup): CommentTextQuery | null {
   return isEmptyGroup(group) ? null : rowToQuery(group);
}

function countNodes(node: CommentTextQuery): number {
   if ('contains' in node) return 1;
   if ('not' in node) return 1 + countNodes(node.not);
   return 1 + ('and' in node ? node.and : node.or).reduce((sum, child) => sum + countNodes(child), 0);
}

/**
 * What is wrong with the tree, with the server's rules; empty when it can be searched. `hasScope` is whether a user or a
 * forum is selected, which a query of exclusions only needs.
 */
export function validateQueryGroup(root: QueryBuilderGroup, hasScope: boolean): string[] {
   // An empty search is valid: it has no text condition (the newest comments, or the selected users and forums).
   if (isEmptyGroup(root)) return [];
   const errors = new Set<string>();
   const texts = new Set<string>();
   const walk = (group: QueryBuilderGroup, depth: number): void => {
      if (depth > QUERY_MAX_DEPTH)
         errors.add(`Legfeljebb ${QUERY_MAX_DEPTH} szint mélységű lehet a keresés.`);
      if (group.rows.length === 0) errors.add('Üres csoport: adj hozzá feltételt, vagy töröld a csoportot.');
      for (const row of group.rows) {
         if (row.kind === 'group') {
            walk(row, depth + 1);
            continue;
         }
         const text = row.text.trim();
         if (text.length < QUERY_TEXT_MIN_LENGTH) {
            errors.add(`Minden szöveg legalább ${QUERY_TEXT_MIN_LENGTH} karakter legyen.`);
         } else if (text.length > QUERY_TEXT_MAX_LENGTH) {
            errors.add(`Egy szöveg legfeljebb ${QUERY_TEXT_MAX_LENGTH} karakter lehet.`);
         }
         if (text) texts.add(text.toLocaleLowerCase());
      }
   };
   walk(root, 1);
   if (texts.size > QUERY_MAX_TEXTS) errors.add(`Legfeljebb ${QUERY_MAX_TEXTS} különböző szöveg lehet.`);
   if (errors.size === 0) {
      const query = rowToQuery(root);
      if (countNodes(query) > QUERY_MAX_NODES)
         errors.add(`Legfeljebb ${QUERY_MAX_NODES} elemből állhat a keresés.`);
      if (positiveTexts(query).length === 0 && !hasScope) {
         errors.add('Csak kizárásokból álló kereséshez válassz felhasználót vagy fórumot is.');
      }
   }
   return [...errors];
}

// #endregion Builder tree
