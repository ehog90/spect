import { GeolocationStep } from './geolocation-step.service';

const place = (label: string, query: string, countryCode: string | null) => ({
  label,
  query,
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
          ...place('Bécs', 'Wien', 'at'),
          geocoded: {
            lat: 48.2,
            lon: 16.37,
            address: 'Wien, Österreich',
            type: 'city',
          },
        },
        {
          ...place('Sehonnafölde', 'Sehonnafölde', null),
          geocoded: null,
        },
      ],
    });
  });

  it('stores nothing when the geocoder fails, so the comment is retried', async () => {
    geocoder.search.mockRejectedValue(new Error('unavailable'));
    await expect(
      service.store('1', [place('Bécs', 'Wien', 'at')]),
    ).rejects.toThrow('unavailable');
    expect(comments.setCommentGeo).not.toHaveBeenCalled();
  });
});
