import { mongo } from 'mongoose';

import {
  CommentTextQuery,
  type CommentTextQueryNode,
  forAnd,
  forContains,
  forNot,
  forOr,
} from './comment-text-query';

const T = forContains;
const Not = forNot;
const And = (...nodes: (CommentTextQueryNode | null)[]) => forAnd(nodes);
const Or = (...nodes: (CommentTextQueryNode | null)[]) => forOr(nodes);

const create = (node: CommentTextQueryNode | null): CommentTextQuery => {
  const { query, error } = CommentTextQuery.tryCreate(node);
  expect(error).toBeNull();
  return query!;
};

const error = (node: CommentTextQueryNode | null): string => {
  const result = CommentTextQuery.tryCreate(node);
  expect(result.query).toBeNull();
  expect(result.error).toBeTruthy();
  return result.error!;
};

describe('CommentTextQuery', () => {
  it.each<[CommentTextQueryNode, string]>([
    [T('adó'), '"adó"'],
    [T('  Adó   '), '"adó"'],
    [T('Magyar   Nemzet'), '"magyar nemzet"'],
    [And(T('adó'), T('költségvetés')), '"adó" AND "költségvetés"'],
    [Or(T('adó'), T('járulék'), T('tb')), '"adó" OR "járulék" OR "tb"'],
    [And(Or(T('adó'), T('járulék')), T('tb')), '("adó" OR "járulék") AND "tb"'],
    [And(T('adó'), Not(T('nyugdíj'))), '"adó" AND NOT "nyugdíj"'],
    [Not(Not(T('adó'))), '"adó"'],
    [
      And(T('adó'), Not(Or(T('nyugdíj'), T('segély')))),
      '"adó" AND NOT "nyugdíj" AND NOT "segély"',
    ],
    [
      And(T('adó'), Not(And(T('nyugdíj'), T('segély')))),
      '"adó" AND (NOT "nyugdíj" OR NOT "segély")',
    ],
    [
      And(T('adó'), And(T('járulék'), And(T('tb')))),
      '"adó" AND "járulék" AND "tb"',
    ],
    [Or(T('adó'), Or(T('járulék'), T('ADÓ'))), '"adó" OR "járulék"'],
    [Or(T('adó')), '"adó"'],
    [Or(And(T('adó'), Not(T('adó'))), T('járulék')), '"járulék"'],
  ])('normalises %j to %s', (node, description) => {
    expect(create(node).description).toBe(description);
  });

  it('takes a single term as a query', () => {
    const query = create(JSON.parse('{"contains":"Autis"}'));
    expect(JSON.stringify(query.normalized)).toBe('{"contains":"autis"}');
    expect(query.isAnchored).toBe(true);
  });

  it('gives the normalised object in the input shape', () => {
    const query = create(
      And(Or(T('Adó'), T('járulék')), Not(Or(T('nyugdíj'), T('nyugdíj')))),
    );
    expect(JSON.stringify(query.normalized)).toBe(
      '{"and":[{"or":[{"contains":"adó"},{"contains":"járulék"}]},{"not":{"contains":"nyugdíj"}}]}',
    );
    expect(create(query.normalized).equals(query)).toBe(true);
  });

  it.each<[CommentTextQueryNode]>([
    [{}],
    [{ contains: 'adó', not: T('tb') }],
    [forAnd([])],
    [Or(T('adó'), null)],
    [T('a')],
    [T('   ')],
    [And(T('adó'), Not(T('Adó')))],
    [Or(T('adó'), Not(T('adó')))],
  ])('rejects %j', (node) => {
    error(node);
  });

  it('rejects a null query', () => {
    expect(CommentTextQuery.tryCreate(null).query).toBeNull();
  });

  it('rejects too many terms', () => {
    const node = forOr(
      Array.from({ length: CommentTextQuery.MAX_TERMS + 1 }, (_, i) =>
        T(`word${i}`),
      ),
    );
    expect(error(node)).toContain('terms');
  });

  it('rejects too deep nesting', () => {
    let node = T('adó');
    for (let i = 0; i < 20; i++) {
      node = i % 2 === 0 ? And(node, T(`x${i}`)) : Or(node, T(`x${i}`));
    }
    expect(error(node)).toContain('nested');
  });

  it('names the invalid node', () => {
    expect(error(And(T('adó'), {}))).toContain('query.and[1]');
  });

  it.each<[CommentTextQueryNode, boolean]>([
    [T('adó'), true],
    [And(T('adó'), Not(T('nyugdíj'))), true],
    [Not(T('adó')), false],
    [Or(T('adó'), Not(T('nyugdíj'))), false],
  ])('knows whether %j requires a positive term', (node, anchored) => {
    expect(create(node).isAnchored).toBe(anchored);
  });

  it('needs authors or forums for a search of exclusions only', () => {
    const rejected = CommentTextQuery.tryCreateForSearch(Not(T('autó')), false);
    expect(rejected.error).toContain('userIds');
    const accepted = CommentTextQuery.tryCreateForSearch(Not(T('autó')), true);
    expect(accepted.query?.description).toBe('NOT "autó"');
  });

  it.each<[CommentTextQueryNode | null]>([
    [null],
    [{}],
    [forAnd([])],
    [forOr([])],
  ])('takes %j as no text condition of a search', (node) => {
    expect(CommentTextQuery.isEmpty(node)).toBe(true);
    expect(CommentTextQuery.tryCreateForSearch(node, false)).toEqual({
      query: null,
      error: null,
    });
  });

  it('lets only the top level be empty', () => {
    expect(CommentTextQuery.isEmpty(And(T('adó'), {}))).toBe(false);
    expect(
      CommentTextQuery.tryCreateForSearch(And(T('adó'), {}), false).query,
    ).toBeNull();
    expect(CommentTextQuery.isEmpty({ and: [], or: [] })).toBe(false);
  });

  it('builds a query from plain texts', () => {
    expect(
      CommentTextQuery.tryFromTexts(['adó', 'a.b'], false).query?.description,
    ).toBe('"adó" OR "a.b"');
    expect(
      JSON.stringify(
        CommentTextQuery.tryFromTexts(['adó'], true).query?.normalized,
      ),
    ).toBe('{"contains":"adó"}');
  });

  it('matches anywhere, not only the whole text', () => {
    const filter = create(T('Autis')).toFilter();
    const regex = filter['comment.message.raw'] as InstanceType<
      typeof mongo.BSONRegExp
    >;
    // No ^/$ anchors: the text may appear anywhere, also inside a longer word ("autista").
    expect(regex.pattern).toBe('autis');
    expect(regex.options).toContain('i');
    expect(new RegExp(regex.pattern, 'i').test('Szerintem ő AUTISTA.')).toBe(
      true,
    );
  });

  it('matches terms literally', () => {
    const filter = create(And(T('a.b'), Not(T('c+')))).toFilter() as {
      $and: Record<
        string,
        { $not?: InstanceType<typeof mongo.BSONRegExp> } & InstanceType<
          typeof mongo.BSONRegExp
        >
      >[];
    };
    expect(filter.$and[0]['comment.message.raw'].pattern).toBe('a\\.b');
    expect(filter.$and[1]['comment.message.raw'].$not?.pattern).toBe('c\\+');
  });
});
