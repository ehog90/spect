import type { ExtractedPlace } from '../utils/places';
import { GeolocationStep } from './geolocation-step.service';

const place = (
  label: string,
  query: string,
  countryCode: string | null,
  alternatives: string[] = [],
): ExtractedPlace => ({
  label,
  query,
  alternatives,
  countryCode,
  zoom: 10,
  approximate: false,
});

describe('GeolocationStep', () => {
  const comments = { isWithoutGeo: vi.fn(), setCommentGeo: vi.fn() };
  const geocoder = { search: vi.fn() };
  const service = new GeolocationStep(
    comments as never,
    geocoder as never,
    { step: () => ({ model: 'claude-haiku-5-5' }) } as never,
  );

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('is pending while the comment has no geo', async () => {
    comments.isWithoutGeo.mockResolvedValue(true);
    expect(await service.isPending('1')).toBe(true);
    expect(comments.isWithoutGeo).toHaveBeenCalledWith('1');
  });

  it('reads the places JSON, and null for another answer', () => {
    expect(service.parse('{"places":[]}')).toEqual([]);
    expect(service.parse('Nincs benne hely.')).toBeNull();
  });

  it('stores the extracted places on the comment with the answers of the geocoder', async () => {
    geocoder.search.mockImplementation(async (query: string) =>
      query === 'Wien'
        ? [
            {
              displayName: 'Wien, Österreich',
              lat: 48.2,
              lon: 16.37,
              type: 'city',
            },
          ]
        : [],
    );
    await service.store('1', [
      place('Bécs', 'Wien', 'at'),
      place('Sehonnafölde', 'Sehonnafölde', null),
    ]);

    expect(geocoder.search).toHaveBeenCalledWith('Wien', 'at', 'hu', 1);
    expect(comments.setCommentGeo).toHaveBeenCalledWith('1', {
      at: expect.any(Date),
      model: 'claude-haiku-5-5',
      places: [
        {
          label: 'Bécs',
          query: 'Wien',
          countryCode: 'at',
          zoom: 10,
          approximate: false,
          geocoded: {
            lat: 48.2,
            lon: 16.37,
            address: 'Wien, Österreich',
            type: 'city',
          },
        },
        {
          label: 'Sehonnafölde',
          query: 'Sehonnafölde',
          countryCode: null,
          zoom: 10,
          approximate: false,
          geocoded: null,
        },
      ],
    });
  });

  it('tries the alternatives in order, and stores the query that found the place', async () => {
    geocoder.search.mockImplementation(async (query: string) =>
      query === 'Sol-Iletsk'
        ? [{ displayName: 'Соль-Илецк', lat: 51.16, lon: 54.99, type: 'town' }]
        : [],
    );
    await service.store('1', [
      place('Szol-Ileck', 'Соль-Илецк, Оренбургская обл', 'ru', [
        'Sol-Iletsk',
        'Соль-Илецк',
      ]),
      place('Sehonnafölde', 'Sehonnafölde', null, ['Nowhere']),
    ]);
    // The places are geocoded side by side, so only the order within a place is fixed.
    const queries = geocoder.search.mock.calls.map(([query]) => query);
    expect(queries.filter((query) => query !== 'Sehonnafölde' && query !== 'Nowhere')).toEqual([
      'Соль-Илецк, Оренбургская обл',
      'Sol-Iletsk',
    ]);
    expect(queries.filter((query) => query === 'Sehonnafölde' || query === 'Nowhere')).toEqual([
      'Sehonnafölde',
      'Nowhere',
    ]);
    const [, { places }] = comments.setCommentGeo.mock.calls[0];
    expect(places).toEqual([
      expect.objectContaining({
        label: 'Szol-Ileck',
        query: 'Sol-Iletsk',
        geocoded: expect.objectContaining({ type: 'town' }),
      }),
      expect.objectContaining({ query: 'Sehonnafölde', geocoded: null }),
    ]);
    expect(places[0]).not.toHaveProperty('alternatives');
  });

  it('stores nothing when the geocoder fails, so the comment is retried', async () => {
    geocoder.search.mockRejectedValue(new Error('unavailable'));
    await expect(
      service.store('1', [place('Bécs', 'Wien', 'at')]),
    ).rejects.toThrow('unavailable');
    expect(comments.setCommentGeo).not.toHaveBeenCalled();
  });
});
