import { describe, expect, it } from 'vitest';

import { buildPlacesMap } from './places-map.tools';

const none = {
  threadId: null,
  userId: null,
  forumIds: null,
  lastHours: null,
  limit: null,
  minZoom: null,
};

describe('buildPlacesMap', () => {
  it('uses the thread first and clears the rest', () => {
    expect(
      buildPlacesMap({
        ...none,
        threadId: ' t1 ',
        userId: 'u1',
        forumIds: ['f'],
        lastHours: 5,
        limit: 3,
      }),
    ).toEqual({
      threadId: 't1',
      userId: null,
      forumIds: [],
      lastHours: null,
      limit: null,
      minZoom: 0,
    });
  });

  it('uses the user next, with the user limit', () => {
    expect(buildPlacesMap({ ...none, userId: 'u1', limit: 9999 })).toEqual({
      threadId: null,
      userId: 'u1',
      forumIds: [],
      lastHours: null,
      limit: 500,
      minZoom: 0,
    });
    expect(buildPlacesMap({ ...none, userId: 'u1' }).limit).toBe(50);
  });

  it('falls back to the forums of a period, every forum without one', () => {
    expect(
      buildPlacesMap({
        ...none,
        forumIds: [' a ', null, 'a', 'b'],
        lastHours: 2000,
      }),
    ).toEqual({
      threadId: null,
      userId: null,
      forumIds: ['a', 'b'],
      lastHours: 744,
      limit: 1000,
      minZoom: 0,
    });
    expect(buildPlacesMap(none)).toMatchObject({ forumIds: [], lastHours: 24 });
  });

  it('keeps the precision filter, clamped to 0-18', () => {
    expect(buildPlacesMap({ ...none, userId: 'u1', minZoom: 14 }).minZoom).toBe(
      14,
    );
    expect(
      buildPlacesMap({ ...none, threadId: 't1', minZoom: 40 }).minZoom,
    ).toBe(18);
    expect(buildPlacesMap({ ...none, minZoom: -3 }).minZoom).toBe(0);
  });
});
