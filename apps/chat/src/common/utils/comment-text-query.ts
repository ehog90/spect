/**
 * The boolean comment text query of the searches, validated and normalised with the same rules as the API and the MCP
 * server (SpectBackend.Core CommentTextQuery): whitespace inside terms collapsed, terms lower-cased, NOT pushed down to
 * the terms (De Morgan), nested AND/OR of the same kind flattened, duplicates removed, an AND that contradicts itself
 * dropped from an OR, an OR that accepts everything rejected, and single-operand groups unwrapped. The chat only needs
 * the normalised object and its description (the database filter is the API's business).
 */

/** One node of a query object. Exactly one property is set. */
export type CommentTextQueryNode = {
  contains?: string;
  not?: CommentTextQueryNode;
  and?: (CommentTextQueryNode | null)[];
  or?: (CommentTextQueryNode | null)[];
};

const MAX_TERMS = 20;
const MAX_DEPTH = 6;
const MAX_NODES = 100;
const MIN_TERM_LENGTH = 2;
const MAX_TERM_LENGTH = 100;

type Term = { kind: 'term'; text: string; negated: boolean };
type Group = { kind: 'and' | 'or'; operands: Node[] };
type Not = { kind: 'not'; operand: Node };
type Node = Term | Group | Not;

class QueryFormatError extends Error {}

/** Thrown by {@link readQueryNode} when the JSON is not a query object (the .NET deserializer's JsonException). */
export class QueryJsonError extends Error {}

/**
 * Reads a query object from JSON the way System.Text.Json deserialises `CommentTextQueryNode` (case-sensitive
 * property names, unknown properties ignored, null for an absent value). A value of the wrong type throws
 * {@link QueryJsonError}.
 */
export const readQueryNode = (value: unknown): CommentTextQueryNode | null => {
  if (value === null) {
    return null;
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new QueryJsonError('not an object');
  }
  const source = value as Record<string, unknown>;
  const node: CommentTextQueryNode = {};
  if ('contains' in source && source.contains !== null) {
    if (typeof source.contains !== 'string') {
      throw new QueryJsonError('contains is not a string');
    }
    node.contains = source.contains;
  }
  if ('not' in source && source.not !== null) {
    node.not = readQueryNode(source.not) ?? undefined;
  }
  for (const name of ['and', 'or'] as const) {
    if (name in source && source[name] !== null) {
      const items = source[name];
      if (!Array.isArray(items)) {
        throw new QueryJsonError(`${name} is not an array`);
      }
      node[name] = items.map((item) => readQueryNode(item));
    }
  }
  return node;
};

export class CommentTextQuery {
  /** Human-readable form of the normalised query, for example `("adó" OR "járulék") AND NOT "nyugdíj"`. */
  readonly description: string;

  private constructor(private readonly root: Node) {
    this.description = describe(root, null);
  }

  /** The normalised query as an object, in the {@link CommentTextQueryNode} shape. */
  get normalized(): CommentTextQueryNode {
    return toDto(this.root);
  }

  /** True when every match must contain at least one positive term. */
  get isAnchored(): boolean {
    return anchored(this.root);
  }

  /** Validates and normalises a query object; the error is in plain English. */
  static tryCreate(node: CommentTextQueryNode | null | undefined): {
    query?: CommentTextQuery;
    error?: string;
  } {
    if (!node) {
      return { error: 'The query is empty.' };
    }
    try {
      const counter = { nodes: 0 };
      const raw = fromDto(node, 'query', 0, counter);
      const normalised = normalize(raw, false);
      if (!normalised) {
        throw new QueryFormatError(
          'The query contradicts itself (it requires a text and its absence at the same time).',
        );
      }
      if (
        new Set(collect(normalised).map((term) => term.text)).size > MAX_TERMS
      ) {
        throw new QueryFormatError(
          `The query must not have more than ${MAX_TERMS} different terms.`,
        );
      }
      if (depth(normalised) > MAX_DEPTH) {
        throw new QueryFormatError(
          `The query must not be nested deeper than ${MAX_DEPTH} levels.`,
        );
      }
      return { query: new CommentTextQuery(normalised) };
    } catch (error) {
      if (error instanceof QueryFormatError) {
        return { error: error.message };
      }
      throw error;
    }
  }

  /** True when the node sets no condition at all: null, `{}`, `{ "and": [] }` or `{ "or": [] }`. */
  static isEmpty(node: CommentTextQueryNode | null | undefined): boolean {
    return (
      !node ||
      (node.contains === undefined &&
        node.not === undefined &&
        (node.and === undefined || node.and.length === 0) &&
        (node.or === undefined || node.or.length === 0) &&
        !(node.and !== undefined && node.or !== undefined))
    );
  }

  /**
   * {@link tryCreate} for a search: an empty query is valid and gives no query; a query of exclusions only is
   * rejected unless the search is narrowed to authors or forums.
   */
  static tryCreateForSearch(
    node: CommentTextQueryNode | null | undefined,
    hasAuthorsOrForums: boolean,
  ): { query?: CommentTextQuery; error?: string } {
    if (CommentTextQuery.isEmpty(node)) {
      return {};
    }
    const created = CommentTextQuery.tryCreate(node);
    if (!created.query) {
      return created;
    }
    if (!created.query.isAnchored && !hasAuthorsOrForums) {
      return {
        error:
          'A query that only excludes texts needs userIds or forumIds; add a text it must contain.',
      };
    }
    return created;
  }
}

/** Trims the values, drops the blank ones and makes them distinct (order kept). */
export const cleanIds = (values: Iterable<string>, max?: number): string[] => {
  const result: string[] = [];
  for (const value of values) {
    if (value.trim().length === 0) {
      continue;
    }
    const trimmed = value.trim();
    if (!result.includes(trimmed)) {
      result.push(trimmed);
    }
  }
  return max === undefined ? result : result.slice(0, max);
};

/** Validates and normalises the query of a search; an empty query is no text condition. */
export const resolveQuery = (
  node: CommentTextQueryNode | null,
  otherTextsGiven: boolean,
  hasAuthorsOrForums: boolean,
): { query?: CommentTextQuery; error?: string } => {
  if (CommentTextQuery.isEmpty(node)) {
    return {};
  }
  if (otherTextsGiven) {
    return { error: 'Use either query or texts, not both.' };
  }
  return CommentTextQuery.tryCreateForSearch(node, hasAuthorsOrForums);
};

const fromDto = (
  node: CommentTextQueryNode | null | undefined,
  path: string,
  level: number,
  counter: { nodes: number },
): Node => {
  if (!node) {
    throw new QueryFormatError(`${path} is null.`);
  }
  if (++counter.nodes > MAX_NODES) {
    throw new QueryFormatError(
      `The query must not have more than ${MAX_NODES} nodes.`,
    );
  }
  if (level > MAX_DEPTH * 2) {
    throw new QueryFormatError(
      `The query must not be nested deeper than ${MAX_DEPTH} levels.`,
    );
  }
  const set =
    (node.contains !== undefined ? 1 : 0) +
    (node.not !== undefined ? 1 : 0) +
    (node.and !== undefined ? 1 : 0) +
    (node.or !== undefined ? 1 : 0);
  if (set !== 1) {
    throw new QueryFormatError(
      `${path} must have exactly one of contains, not, and, or.`,
    );
  }
  if (node.contains !== undefined) {
    return toTerm(node.contains, path);
  }
  if (node.not !== undefined) {
    return {
      kind: 'not',
      operand: fromDto(node.not, `${path}.not`, level + 1, counter),
    };
  }
  const [name, items] =
    node.and !== undefined
      ? (['and', node.and] as const)
      : (['or', node.or ?? []] as const);
  if (items.length === 0) {
    throw new QueryFormatError(`${path}.${name} must not be empty.`);
  }
  return {
    kind: name,
    operands: items.map((item, i) =>
      fromDto(item, `${path}.${name}[${i}]`, level + 1, counter),
    ),
  };
};

const toTerm = (raw: string, path: string): Term => {
  // Matching is case-insensitive, so the lower-case form is the canonical one.
  const text = raw.trim().replace(/\s+/g, ' ').toLowerCase();
  if (text.length < MIN_TERM_LENGTH) {
    throw new QueryFormatError(
      `${path}.contains must have at least ${MIN_TERM_LENGTH} characters.`,
    );
  }
  if (text.length > MAX_TERM_LENGTH) {
    throw new QueryFormatError(
      `${path}.contains must not be longer than ${MAX_TERM_LENGTH} characters.`,
    );
  }
  return { kind: 'term', text, negated: false };
};

const equals = (a: Node, b: Node): boolean => {
  if (a.kind === 'term' && b.kind === 'term') {
    return a.text === b.text && a.negated === b.negated;
  }
  if ((a.kind === 'and' || a.kind === 'or') && a.kind === b.kind) {
    const other = b as Group;
    return (
      a.operands.length === other.operands.length &&
      a.operands.every((x, i) => equals(x, other.operands[i]))
    );
  }
  return false;
};

/** Negation normal form with flattening, deduplication and contradiction checks. Null: unsatisfiable. */
const normalize = (node: Node, negate: boolean): Node | null => {
  switch (node.kind) {
    case 'term':
      return { ...node, negated: node.negated !== negate };
    case 'not':
      return normalize(node.operand, !negate);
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
    if (!operand) {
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
  const terms = flat.filter((node): node is Term => node.kind === 'term');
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
  return flat.length === 1
    ? flat[0]
    : { kind: isAnd ? 'and' : 'or', operands: flat };
};

const collect = (node: Node): Term[] =>
  node.kind === 'term'
    ? [node]
    : node.kind === 'not'
      ? []
      : node.operands.flatMap(collect);

const depth = (node: Node): number =>
  node.kind === 'and' || node.kind === 'or'
    ? 1 + Math.max(...node.operands.map(depth))
    : 0;

const anchored = (node: Node): boolean =>
  node.kind === 'term'
    ? !node.negated
    : node.kind === 'and'
      ? node.operands.some(anchored)
      : node.kind === 'or'
        ? node.operands.every(anchored)
        : false;

const toDto = (node: Node): CommentTextQueryNode => {
  switch (node.kind) {
    case 'term':
      return node.negated
        ? { not: { contains: node.text } }
        : { contains: node.text };
    case 'and':
      return { and: node.operands.map(toDto) };
    case 'or':
      return { or: node.operands.map(toDto) };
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
      // OR binds weaker than AND, so it needs parentheses inside an AND.
      const text = node.operands
        .map((operand) => describe(operand, node))
        .join(' OR ');
      return parent?.kind === 'and' ? `(${text})` : text;
    }
    default:
      throw new Error('The query is not normalised.');
  }
};
