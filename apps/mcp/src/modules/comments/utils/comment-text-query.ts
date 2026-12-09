import { mongo } from 'mongoose';
import * as z from 'zod';

/**
 * One node of a boolean comment text query. Exactly one property is set: `{ contains: 'adó' }` matches comments
 * whose text contains it anywhere (not an exact match), `{ not: node }` negates a node, `{ and: [nodes] }`
 * requires all, `{ or: [nodes] }` any. A single `contains` is a complete query.
 */
export type CommentTextQueryNode = {
  contains?: string | null;
  not?: CommentTextQueryNode | null;
  and?: (CommentTextQueryNode | null)[] | null;
  or?: (CommentTextQueryNode | null)[] | null;
};

const CONTAINS_DESCRIPTION =
  'Plain text the comment must contain: it matches when the text appears anywhere in the comment, case-insensitively, also inside a longer word (so a word stem matches its inflected forms). It is not an exact match and not a regular expression.';
const NOT_DESCRIPTION =
  'A node the comment must not match, for example { "contains": "nyugdíj" } for comments that do not contain that text.';
const NODE_DESCRIPTION =
  'A boolean comment text query node. Set exactly one of contains, not, and, or. A single { "contains": "..." } is a complete query.';

/** The JSON schema of a query node, for the tool parameters and results. */
export const CommentTextQueryNodeSchema: z.ZodType<CommentTextQueryNode> = z
  .object({
    contains: z.string().nullable().optional().describe(CONTAINS_DESCRIPTION),
    get not() {
      return CommentTextQueryNodeSchema.nullable()
        .optional()
        .describe(NOT_DESCRIPTION);
    },
    get and() {
      return z
        .array(CommentTextQueryNodeSchema)
        .nullable()
        .optional()
        .describe('Nodes the comment must all match.');
    },
    get or() {
      return z
        .array(CommentTextQueryNodeSchema)
        .nullable()
        .optional()
        .describe('Nodes of which the comment must match at least one.');
    },
  })
  .describe(NODE_DESCRIPTION);

export const forContains = (text: string): CommentTextQueryNode => ({
  contains: text,
});
export const forNot = (
  node: CommentTextQueryNode | null,
): CommentTextQueryNode => ({ not: node });
export const forAnd = (
  nodes: (CommentTextQueryNode | null)[],
): CommentTextQueryNode => ({ and: nodes });
export const forOr = (
  nodes: (CommentTextQueryNode | null)[],
): CommentTextQueryNode => ({ or: nodes });

type Term = { kind: 'term'; text: string; negated: boolean };
type And = { kind: 'and'; operands: Node[] };
type Or = { kind: 'or'; operands: Node[] };
/** Only in the raw tree; normalisation removes it. */
type Not = { kind: 'not'; operand: Node };
type Node = Term | And | Or | Not;

class QueryFormatError extends Error {}

const isSet = (value: unknown): boolean =>
  value !== null && value !== undefined;

const equals = (a: Node, b: Node): boolean => {
  if (a.kind !== b.kind) {
    return false;
  }
  if (a.kind === 'term') {
    const other = b as Term;
    return a.text === other.text && a.negated === other.negated;
  }
  if (a.kind === 'not') {
    return equals(a.operand, (b as Not).operand);
  }
  const operands = (b as And | Or).operands;
  return (
    a.operands.length === operands.length &&
    a.operands.every((operand, i) => equals(operand, operands[i]))
  );
};

const escapeRegex = (text: string): string =>
  text.replace(/[\\^$.|?*+()[\]{}\-#\s]/g, (c) => `\\${c}`);

/**
 * A validated, normalised boolean text query over comment messages, built from a {@link CommentTextQueryNode}.
 *
 * A `contains` term matches when the message contains it as plain text anywhere, also inside a longer word,
 * case-insensitively; it is not an exact match and never a regular expression. {@link CommentTextQuery.tryCreate}
 * normalises before anything reaches the database: whitespace inside terms is collapsed, terms are lower-cased, NOT
 * is pushed down to the terms (De Morgan, double negation removed), nested AND/OR of the same kind are flattened,
 * duplicate operands are removed, an AND that contradicts itself (`x AND NOT x`) is dropped from an OR (and the
 * query is rejected when nothing is left), an OR that accepts everything (`x OR NOT x`) is rejected, and
 * single-operand groups are unwrapped.
 */
export class CommentTextQuery {
  static readonly MAX_TERMS = 20;
  static readonly MAX_DEPTH = 6;
  static readonly MAX_NODES = 100;
  static readonly MIN_TERM_LENGTH = 2;
  static readonly MAX_TERM_LENGTH = 100;

  /** Human-readable form of the normalised query, for example `("adó" OR "járulék") AND NOT "nyugdíj"`. */
  readonly description: string;

  private constructor(private readonly root: Node) {
    this.description = describe(root, null);
  }

  /** The normalised query as an object, in the {@link CommentTextQueryNode} shape. */
  get normalized(): CommentTextQueryNode {
    return toDto(this.root);
  }

  /** The distinct terms the query looks for (or excludes). */
  get terms(): string[] {
    return [...new Set(collect(this.root).map((term) => term.text))];
  }

  /** True when every match must contain at least one positive term. */
  get isAnchored(): boolean {
    return anchored(this.root);
  }

  toString(): string {
    return this.description;
  }

  equals(other: CommentTextQuery): boolean {
    return other.description === this.description;
  }

  /** Validates and normalises a query object. */
  static tryCreate(
    node: CommentTextQueryNode | null | undefined,
  ): { query: CommentTextQuery; error: null } | { query: null; error: string } {
    if (node === null || node === undefined) {
      return { query: null, error: 'The query is empty.' };
    }
    try {
      const counter = { nodes: 0 };
      const raw = fromDto(node, 'query', 0, counter);
      const normalised = normalize(raw, false);
      if (normalised === null) {
        throw new QueryFormatError(
          'The query contradicts itself (it requires a text and its absence at the same time).',
        );
      }
      if (
        new Set(collect(normalised).map((term) => term.text)).size >
        CommentTextQuery.MAX_TERMS
      ) {
        throw new QueryFormatError(
          `The query must not have more than ${CommentTextQuery.MAX_TERMS} different terms.`,
        );
      }
      if (depth(normalised) > CommentTextQuery.MAX_DEPTH) {
        throw new QueryFormatError(
          `The query must not be nested deeper than ${CommentTextQuery.MAX_DEPTH} levels.`,
        );
      }
      return { query: new CommentTextQuery(normalised), error: null };
    } catch (error) {
      if (error instanceof QueryFormatError) {
        return { query: null, error: error.message };
      }
      throw error;
    }
  }

  /**
   * True when the node sets no condition at all: null, `{}`, `{ and: [] }` or `{ or: [] }`. Only the top level
   * counts: an empty node inside another node is still an error.
   */
  static isEmpty(node: CommentTextQueryNode | null | undefined): boolean {
    if (node === null || node === undefined) {
      return true;
    }
    return (
      !isSet(node.contains) &&
      !isSet(node.not) &&
      (!isSet(node.and) || node.and!.length === 0) &&
      (!isSet(node.or) || node.or!.length === 0) &&
      !(isSet(node.and) && isSet(node.or))
    );
  }

  /**
   * {@link tryCreate} for a search. An empty query is valid and gives a null query (no text condition). A query of
   * exclusions only is rejected unless the search is narrowed to authors or forums.
   */
  static tryCreateForSearch(
    node: CommentTextQueryNode | null | undefined,
    hasAuthorsOrForums: boolean,
  ):
    | { query: CommentTextQuery | null; error: null }
    | { query: null; error: string } {
    if (CommentTextQuery.isEmpty(node)) {
      return { query: null, error: null };
    }
    const created = CommentTextQuery.tryCreate(node);
    if (created.query === null) {
      return created;
    }
    if (!created.query.isAnchored && !hasAuthorsOrForums) {
      return {
        query: null,
        error:
          'A query that only excludes texts needs userIds or forumIds; add a text it must contain.',
      };
    }
    return created;
  }

  /** A query that matches any (matchAll false) or all of the plain texts. */
  static tryFromTexts(
    texts: string[],
    matchAll: boolean,
  ): { query: CommentTextQuery; error: null } | { query: null; error: string } {
    const terms = texts.map(forContains);
    const node =
      terms.length === 1 ? terms[0] : matchAll ? forAnd(terms) : forOr(terms);
    return CommentTextQuery.tryCreate(node);
  }

  /** The MongoDB filter on `comment.message.raw` for this query. */
  toFilter(): Record<string, unknown> {
    return toFilter(this.root);
  }
}

const RAW = 'comment.message.raw';

// Containment, not equality: no ^ or $ anchors, so it matches anywhere in the message. The text is matched
// literally: every regular expression character is escaped.
const toRegex = (text: string) => new mongo.BSONRegExp(escapeRegex(text), 'is');

const toFilter = (node: Node): Record<string, unknown> => {
  switch (node.kind) {
    case 'term':
      return node.negated
        ? { [RAW]: { $not: toRegex(node.text) } }
        : { [RAW]: toRegex(node.text) };
    case 'and':
      return { $and: node.operands.map(toFilter) };
    case 'or':
      return { $or: node.operands.map(toFilter) };
    default:
      throw new Error('The query is not normalised.');
  }
};

const fromDto = (
  node: CommentTextQueryNode | null | undefined,
  path: string,
  level: number,
  counter: { nodes: number },
): Node => {
  if (node === null || node === undefined) {
    throw new QueryFormatError(`${path} is null.`);
  }
  if (++counter.nodes > CommentTextQuery.MAX_NODES) {
    throw new QueryFormatError(
      `The query must not have more than ${CommentTextQuery.MAX_NODES} nodes.`,
    );
  }
  if (level > CommentTextQuery.MAX_DEPTH * 2) {
    throw new QueryFormatError(
      `The query must not be nested deeper than ${CommentTextQuery.MAX_DEPTH} levels.`,
    );
  }
  const set = [node.contains, node.not, node.and, node.or].filter(isSet).length;
  if (set !== 1) {
    throw new QueryFormatError(
      `${path} must have exactly one of contains, not, and, or.`,
    );
  }
  if (isSet(node.contains)) {
    return toTerm(node.contains!, path);
  }
  if (isSet(node.not)) {
    return {
      kind: 'not',
      operand: fromDto(node.not, `${path}.not`, level + 1, counter),
    };
  }
  const [name, items] = isSet(node.and)
    ? ['and' as const, node.and!]
    : ['or' as const, node.or!];
  if (items.length === 0) {
    throw new QueryFormatError(`${path}.${name} must not be empty.`);
  }
  const operands = items.map((item, i) =>
    fromDto(item, `${path}.${name}[${i}]`, level + 1, counter),
  );
  return { kind: name, operands };
};

const toTerm = (raw: string, path: string): Term => {
  // Matching is case-insensitive, so the lower-case form is the canonical one.
  const text = raw.trim().replace(/\s+/g, ' ').toLowerCase();
  if (text.length < CommentTextQuery.MIN_TERM_LENGTH) {
    throw new QueryFormatError(
      `${path}.contains must have at least ${CommentTextQuery.MIN_TERM_LENGTH} characters.`,
    );
  }
  if (text.length > CommentTextQuery.MAX_TERM_LENGTH) {
    throw new QueryFormatError(
      `${path}.contains must not be longer than ${CommentTextQuery.MAX_TERM_LENGTH} characters.`,
    );
  }
  return { kind: 'term', text, negated: false };
};

/** Negation normal form with flattening, deduplication and contradiction checks. Null: unsatisfiable. */
const normalize = (node: Node, negate: boolean): Node | null => {
  switch (node.kind) {
    case 'term':
      return { ...node, negated: node.negated !== negate };
    case 'not':
      return normalize(node.operand, !negate);
    // De Morgan: NOT (a AND b) = NOT a OR NOT b, NOT (a OR b) = NOT a AND NOT b.
    case 'and':
      return combine(
        node.operands.map((operand) => normalize(operand, negate)),
        !negate,
      );
    case 'or':
      return combine(
        node.operands.map((operand) => normalize(operand, negate)),
        negate,
      );
  }
};

/** A null operand is unsatisfiable: it voids an AND and is dropped from an OR. */
const combine = (operands: (Node | null)[], isAnd: boolean): Node | null => {
  const flat: Node[] = [];
  for (const operand of operands) {
    if (operand === null) {
      if (isAnd) {
        return null;
      }
      continue;
    }
    const inner =
      isAnd && operand.kind === 'and'
        ? operand.operands
        : !isAnd && operand.kind === 'or'
          ? operand.operands
          : [operand];
    for (const item of inner) {
      if (!flat.some((existing) => equals(existing, item))) {
        flat.push(item);
      }
    }
  }

  // x AND NOT x can never match, which voids the AND. x OR NOT x always matches, which is useless as a search, so
  // the whole query is rejected.
  const terms = flat.filter((item): item is Term => item.kind === 'term');
  if (
    terms.some((term) =>
      terms.some(
        (other) => other.text === term.text && other.negated !== term.negated,
      ),
    )
  ) {
    if (isAnd) {
      return null;
    }
    throw new QueryFormatError(
      'The query matches every comment (it accepts a text and its absence).',
    );
  }

  if (flat.length === 0) {
    return null;
  }
  if (flat.length === 1) {
    return flat[0];
  }
  return isAnd
    ? { kind: 'and', operands: flat }
    : { kind: 'or', operands: flat };
};

const collect = (node: Node): Term[] => {
  switch (node.kind) {
    case 'term':
      return [node];
    case 'and':
    case 'or':
      return node.operands.flatMap(collect);
    default:
      return [];
  }
};

const depth = (node: Node): number =>
  node.kind === 'and' || node.kind === 'or'
    ? 1 + Math.max(...node.operands.map(depth))
    : 0;

const anchored = (node: Node): boolean => {
  switch (node.kind) {
    case 'term':
      return !node.negated;
    case 'and':
      return node.operands.some(anchored);
    case 'or':
      return node.operands.every(anchored);
    default:
      return false;
  }
};

const toDto = (node: Node): CommentTextQueryNode => {
  switch (node.kind) {
    case 'term':
      return node.negated
        ? forNot(forContains(node.text))
        : forContains(node.text);
    case 'and':
      return forAnd(node.operands.map(toDto));
    case 'or':
      return forOr(node.operands.map(toDto));
    default:
      throw new Error('The query is not normalised.');
  }
};

const describe = (node: Node, parent: Node | null): string => {
  switch (node.kind) {
    case 'term':
      return `${node.negated ? 'NOT ' : ''}"${node.text}"`;
    case 'and':
      return node.operands
        .map((operand) => describe(operand, node))
        .join(' AND ');
    case 'or': {
      const text = node.operands
        .map((operand) => describe(operand, node))
        .join(' OR ');
      // OR binds weaker than AND, so it needs parentheses inside an AND.
      return parent?.kind === 'and' ? `(${text})` : text;
    }
    default:
      throw new Error('The query is not normalised.');
  }
};
