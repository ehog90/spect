import { collectEntities } from './entity-extractor';
import { readPlacesMap } from '../../chat/tools/show-results';
import { EntitySelection } from './entity-selection';
import { KnownEntities } from '../types/saved-thread';

describe('collectEntities', () => {
  it('reads threads and lets them replace comment-only threads', () => {
    const known = new KnownEntities();
    collectEntities(
      {
        comments: [
          {
            threadId: 't1',
            threadName: 'Cím',
            threadLink: 'https://x',
            forumId: 'f',
          },
        ],
      },
      known,
    );
    expect(JSON.stringify(known.threads.get('t1'))).toBe(
      '{"threadId":"t1","cleanTitle":"Cím","title":"Cím","signedLink":null,"message":null,"link":"https://x",' +
        '"created":"0001-01-01T00:00:00","slug":null,"forumId":"f","lastPush":"0001-01-01T00:00:00","commentCount":0}',
    );
    collectEntities(
      [
        {
          ThreadId: 't1',
          title: 'Új',
          lastPush: '2026-12-09T10:00:00Z',
          created: '2026-12-01T08:00:00',
          commentCount: 3,
        },
      ],
      known,
    );
    const thread = JSON.parse(JSON.stringify(known.threads.get('t1')));
    expect(thread).toMatchObject({
      title: 'Új',
      lastPush: '2026-12-09T10:00:00Z',
      created: '2026-12-01T08:00:00',
      commentCount: 3,
    });
    // A comment does not overwrite a full thread.
    collectEntities({ threadId: 't1', threadName: 'Régi' }, known);
    expect(known.threads.get('t1')?.title).toBe('Új');
  });
});

describe('EntitySelection', () => {
  it('keeps distinct trimmed IDs and replaces per-user blocks', () => {
    const selection = new EntitySelection();
    selection.add([' 1 ', '1', '', '2'], [], [], []);
    selection.addWordClouds([
      { userId: '1', days: 1, hungarianStem: true },
      { userId: '2', days: null, hungarianStem: true },
      { userId: '1', days: 7, hungarianStem: false },
    ]);
    expect(selection.userIds).toEqual(['1', '2']);
    expect(selection.wordClouds.map((w) => [w.userId, w.days])).toEqual([
      ['2', null],
      ['1', 7],
    ]);
  });
});

describe('places maps', () => {
  it('reads one source of a build_places_map result, thread first', () => {
    expect(
      readPlacesMap({
        threadId: 't1',
        userId: 'u1',
        forumIds: ['f'],
        lastHours: 24,
        limit: 10,
      }),
    ).toEqual({
      threadId: 't1',
      userId: null,
      forumIds: [],
      lastHours: null,
      limit: null,
      minZoom: 0,
    });
    expect(
      readPlacesMap({
        threadId: null,
        userId: 'u1',
        forumIds: [],
        lastHours: null,
        limit: 50,
      }),
    ).toEqual({
      threadId: null,
      userId: 'u1',
      forumIds: [],
      lastHours: null,
      limit: 50,
      minZoom: 0,
    });
    expect(
      readPlacesMap({
        threadId: null,
        userId: null,
        forumIds: [' a ', 'a', 'b'],
        lastHours: 24,
        limit: 1000,
      }),
    ).toEqual({
      threadId: null,
      userId: null,
      forumIds: ['a', 'b'],
      lastHours: 24,
      limit: 1000,
      minZoom: 0,
    });
    expect(
      readPlacesMap({ threadId: null, userId: null, forumIds: [] }),
    ).toBeNull();
    expect(readPlacesMap('nope')).toBeNull();
    expect(
      readPlacesMap({ userId: 'u1', limit: 50, minZoom: 30 })?.minZoom,
    ).toBe(18);
  });

  it('attaches each map once', () => {
    const selection = new EntitySelection();
    const map = {
      minZoom: 0,
      threadId: null,
      userId: 'u1',
      forumIds: [],
      lastHours: null,
      limit: 50,
    };
    selection.addPlacesMap(map);
    selection.addPlacesMap({ ...map });
    expect(selection.placesMaps).toEqual([map]);
  });
});
