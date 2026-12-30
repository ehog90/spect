import { ChainedGeocoder } from './chained-geocoder';
import type { GeocodeResult, Geocoder } from './geocoder';
import { round4 } from './geocoder';
import { parseGeocoderNames } from './geocoder-factories';
import { parsePhoton } from './photon.geocoder';

const place = (displayName: string): GeocodeResult => ({
  displayName,
  lat: 47.5,
  lon: 19.04,
  type: 'city',
});

const fake = (name: string, behaviour: () => Promise<GeocodeResult[]>) => {
  const search = vi.fn(behaviour);
  const geocoder: Geocoder = { name, search };
  return { geocoder, search };
};

describe('parseGeocoderNames', () => {
  it('defaults to nominatim', () => {
    expect(parseGeocoderNames(undefined)).toEqual(['nominatim']);
  });

  it('trims, lowercases and removes repeated names, keeping the order', () => {
    expect(parseGeocoderNames(' Photon , nominatim,photon,')).toEqual([
      'photon',
      'nominatim',
    ]);
  });

  it('rejects an empty list and an unknown name', () => {
    expect(() => parseGeocoderNames(' , ')).toThrow(
      'GEOCODERS is empty. Available: photon, nominatim.',
    );
    expect(() => parseGeocoderNames('photon,google')).toThrow(
      "Unknown geocoder 'google' in GEOCODERS. Available: photon, nominatim.",
    );
  });
});

describe('ChainedGeocoder', () => {
  it('returns the first geocoder that finds the place', async () => {
    const first = fake('first', async () => [place('A')]);
    const second = fake('second', async () => [place('B')]);
    const chain = new ChainedGeocoder([first.geocoder, second.geocoder]);
    expect(await chain.search('q', null, 'hu', 1)).toEqual([place('A')]);
    expect(second.search).not.toHaveBeenCalled();
    expect(chain.name).toBe('first,second');
  });

  it('falls through on an empty result and returns empty when nothing is found', async () => {
    const first = fake('first', async () => []);
    const second = fake('second', async () => []);
    expect(
      await new ChainedGeocoder([first.geocoder, second.geocoder]).search(
        'q',
        null,
        null,
        1,
      ),
    ).toEqual([]);
    expect(second.search).toHaveBeenCalledOnce();
  });

  it('skips a failed geocoder for a minute', async () => {
    let now = 1_000_000;
    const first = fake('first', async () => {
      throw new Error('down');
    });
    const second = fake('second', async () => [place('B')]);
    const chain = new ChainedGeocoder(
      [first.geocoder, second.geocoder],
      () => now,
    );
    expect(await chain.search('q', null, null, 1)).toEqual([place('B')]);
    now += 59_999;
    expect(await chain.search('q', null, null, 1)).toEqual([place('B')]);
    expect(first.search).toHaveBeenCalledTimes(1);
    now += 1;
    await chain.search('q', null, null, 1);
    expect(first.search).toHaveBeenCalledTimes(2);
  });

  it('still tries the last geocoder when every earlier one is skipped, and rethrows the last failure', async () => {
    let now = 0;
    const only = fake('only', async () => {
      throw new Error(`down at ${now}`);
    });
    const chain = new ChainedGeocoder([only.geocoder], () => now);
    await expect(chain.search('q', null, null, 1)).rejects.toThrow('down at 0');
    now = 10;
    await expect(chain.search('q', null, null, 1)).rejects.toThrow(
      'down at 10',
    );
  });

  it('returns empty when a skipped geocoder is followed by one that finds nothing', async () => {
    let now = 0;
    const first = fake('first', async () => {
      throw new Error('down');
    });
    const second = fake('second', async () => []);
    const chain = new ChainedGeocoder(
      [first.geocoder, second.geocoder],
      () => now,
    );
    await expect(chain.search('q', null, null, 1)).rejects.toThrow('down');
    now = 10;
    expect(await chain.search('q', null, null, 1)).toEqual([]);
  });
});

describe('round4', () => {
  // Math.Round(x, 4) results of .NET: the exact binary value is rounded, ties to even.
  it.each([
    [33.00005, 33.0001],
    [16.17635, 16.1763],
    [1.00005, 1.0001],
    [2.00015, 2.0002],
    [-2.00035, -2.0004],
    [0.00015, 0.0001],
    [2.5e-5, 0],
    [123.45675, 123.4567],
  ])('rounds %d to %d', (value, expected) => {
    expect(round4(value)).toBe(expected);
  });
});

const photonBody = (coordinates: unknown) =>
  JSON.stringify({
    features: [
      {
        properties: { name: 'Budapest', type: 'city' },
        geometry: { coordinates },
      },
    ],
  });

describe('parsePhoton', () => {
  it('fails the geocoder for a coordinate that is not a number, as TryGetDouble does', () => {
    expect(() =>
      parsePhoton(photonBody(['x', 2]), 'budapest', new Set(), 1),
    ).toThrow();
  });

  it('skips a feature with fewer than two coordinates', () => {
    expect(parsePhoton(photonBody([19]), 'budapest', new Set(), 1)).toEqual([]);
  });
});
