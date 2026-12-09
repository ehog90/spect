import { parsePlaces, readMatch, zoomOf } from './place-locator.service';

describe('place extraction', () => {
  it('reads the JSON around fences and drops bad entries', () => {
    const text =
      'Itt:\n```json\n{"places":[{"commentId":"c1","query":"Lánchíd, Budapest","label":"Lánchíd","countryCode":"HU","zoom":30,"approximate":true},' +
      '{"commentId":"c2"},{"commentId":3,"query":"Wien","countryCode":"aut"}]}\n```';
    expect(parsePlaces(text)).toEqual([
      {
        commentId: 'c1',
        query: 'Lánchíd, Budapest',
        label: 'Lánchíd',
        countryCode: 'hu',
        zoom: 18,
        approximate: true,
      },
      {
        commentId: '3',
        query: 'Wien',
        label: 'Wien',
        countryCode: null,
        zoom: null,
        approximate: false,
      },
    ]);
    expect(parsePlaces('nincs json')).toEqual([]);
  });

  it('reads the matches of geocode_places in order', () => {
    const result = {
      result: [
        { match: { lat: 1.5, lon: 2, displayName: 'X', type: 'city' } },
        { match: null },
      ],
    };
    expect(readMatch(result, 0)).toEqual({
      lat: 1.5,
      lon: 2,
      displayName: 'X',
      type: 'city',
    });
    expect(readMatch(result, 1)).toBeNull();
    expect(readMatch(result, 2)).toBeNull();
    expect(zoomOf('city')).toBe(10);
    expect(zoomOf(null)).toBe(15);
  });
});
