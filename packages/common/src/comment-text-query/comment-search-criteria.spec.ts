import {
  cleanIds,
  INVALID_QUERY_JSON,
  tryParseQuery,
  tryResolveQuery,
  tryResolveSearch,
} from './comment-search-criteria';

describe('comment search criteria', () => {
  it('accepts no criterion', () => {
    const { resolved, error } = tryResolveSearch(null, null, true, null, null);
    expect(error).toBeNull();
    expect(resolved).toEqual({ textQuery: null, userIds: [], forumIds: [] });
  });

  it('trims IDs and makes them distinct', () => {
    const { resolved } = tryResolveSearch(
      null,
      null,
      true,
      [' 1 ', '1', '', '2'],
      ['f'],
    );
    expect(resolved?.userIds).toEqual(['1', '2']);
    expect(resolved?.forumIds).toEqual(['f']);
    expect(cleanIds(['a', 'b', 'c'], 2)).toEqual(['a', 'b']);
  });

  it('normalises the query', () => {
    const { node } = tryParseQuery('{"contains":"Adó"}');
    const { textQuery, error } = tryResolveQuery(node, false, false);
    expect(error).toBeNull();
    expect(textQuery?.normalized.contains).toBe('adó');
  });

  it('needs a scope for exclusions only', () => {
    const { node } = tryParseQuery('{"not":{"contains":"autó"}}');
    expect(tryResolveQuery(node, false, false).error).toBeTruthy();
    expect(tryResolveQuery(node, false, true).error).toBeNull();
  });

  it('takes an empty query as no condition', () => {
    const { node } = tryParseQuery('{}');
    expect(tryResolveQuery(node, false, false)).toEqual({
      textQuery: null,
      error: null,
    });
  });

  it('rejects a query and texts together', () => {
    const { node } = tryParseQuery('{"contains":"adó"}');
    expect(tryResolveSearch(node, ['x'], true, null, null).error).toContain(
      'not both',
    );
  });

  it('rejects bad JSON', () => {
    expect(tryParseQuery('{oops').error).toBe(INVALID_QUERY_JSON);
  });
});
