import { MAX_PLACES, parsePlaces } from './places';

describe('parsePlaces', () => {
  it('reads the places and tolerates fences around the JSON', () => {
    const answer =
      '```json\n{"places":[{"label":"Bécs","query":"Wien","countryCode":"AT","zoom":10,"approximate":false}]}\n```';
    expect(parsePlaces(answer)).toEqual([
      {
        label: 'Bécs',
        query: 'Wien',
        countryCode: 'at',
        zoom: 10,
        approximate: false,
      },
    ]);
  });

  it('tells no places from an answer that is not the expected JSON', () => {
    expect(parsePlaces('{"places":[]}')).toEqual([]);
    expect(parsePlaces('Nincs benne hely.')).toBeNull();
    expect(parsePlaces('{"places":[{"label":"Bécs","que')).toBeNull();
    expect(parsePlaces('{"hely":[]}')).toBeNull();
  });

  it('drops unusable and repeated entries, and fills in the rest', () => {
    const answer = JSON.stringify({
      places: [
        { query: 'Szeged', countryCode: 'Hungary', zoom: 99 },
        { query: 'szeged' },
        { label: 'x' },
        { query: 'a'.repeat(201) },
        null,
      ],
    });
    expect(parsePlaces(answer)).toEqual([
      {
        label: 'Szeged',
        query: 'Szeged',
        countryCode: null,
        zoom: 18,
        approximate: false,
      },
    ]);
  });

  it('limits the number of places', () => {
    const places = Array.from({ length: 30 }, (_, i) => ({ query: `p${i}` }));
    expect(parsePlaces(JSON.stringify({ places }))).toHaveLength(MAX_PLACES);
  });
});
