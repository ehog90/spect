import { collectEntities } from './entity-extractor';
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

  it('completes a marker from the geocoding call that found it', () => {
    const selection = new EntitySelection();
    selection.recordGeocode(47.497912, 19.040235, 'c1', null, 'Budapest');
    const marker = selection.completeMarker({
      label: 'Budapest',
      lat: 47.49791,
      lon: 19.04024,
      address: null,
      commentId: null,
      userId: null,
      approximate: false,
      zoom: null,
    });
    expect(marker).toMatchObject({ commentId: 'c1', address: 'Budapest' });
  });
});
