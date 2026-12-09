/**
 * A forward geocoder: turns a place name or address into coordinates. The tools only know this type; the
 * implementations and their precedence are chosen at start by the GEOCODERS environment variable (see
 * geocoding.module.ts), and the chained geocoder tries them in that order. To add another geocoder, implement this
 * type, add it to GEOCODER_FACTORIES under a new name, and put the name into GEOCODERS.
 */
export type Geocoder = {
  /** The name the geocoder is selected by in GEOCODERS, for example nominatim. */
  readonly name: string;
  /**
   * Finds up to limit matches, best first. An empty list means not found; a rejection means the service is
   * unavailable.
   * @param countryCodes Comma-separated ISO 3166-1 alpha-2 codes to restrict the search to, or null.
   * @param language BCP 47 tag of the language of the returned names, or null.
   */
  search(
    query: string,
    countryCodes: string | null,
    language: string | null,
    limit: number,
  ): Promise<GeocodeResult[]>;
};

/**
 * displayName: short name of the place (the first two parts of the OpenStreetMap name and the country); lat, lon:
 * WGS84 degrees with 4 decimals; type: OSM type, for example residential, town or city (tells a street from a city).
 */
export type GeocodeResult = {
  displayName: string;
  lat: number;
  lon: number;
  type: string | null;
};

/**
 * Math.Round(value, 4) of .NET: the exact binary value of the double rounded to 4 decimals, half to even (a double
 * is almost never exactly halfway, so 33.00005, stored as slightly more, becomes 33.0001), then the nearest double.
 */
export const round4 = (value: number): number => {
  if (value === 0 || !Number.isFinite(value)) {
    return value;
  }
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  const negative = bits >> 63n === 1n;
  const exponentBits = Number((bits >> 52n) & 0x7ffn);
  const fraction = bits & 0xfffffffffffffn;
  // value = mantissa * 2^exponent exactly.
  const mantissa = exponentBits === 0 ? fraction : fraction | (1n << 52n);
  const exponent = (exponentBits === 0 ? 1 : exponentBits) - 1075;
  let numerator = mantissa * 10_000n;
  let denominator = 1n;
  if (exponent >= 0) {
    numerator <<= BigInt(exponent);
  } else {
    denominator <<= BigInt(-exponent);
  }
  let quotient = numerator / denominator;
  const twice = (numerator % denominator) * 2n;
  if (twice > denominator || (twice === denominator && quotient % 2n === 1n)) {
    quotient += 1n;
  }
  const rounded = Number(quotient) / 10_000;
  return negative ? -rounded : rounded;
};

/** Uri.EscapeDataString: encodeURIComponent that also escapes ! ' ( ) *. */
export const escapeDataString = (value: string): string =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/** The cache key of a search: the lower-case query, the country codes, the language and the limit. */
export const cacheKey = (
  query: string,
  countryCodes: string | null,
  language: string | null,
  limit: number,
): string =>
  [query.toLowerCase(), countryCodes ?? '', language ?? '', String(limit)].join(
    '|',
  );

/** Answers of a geocoder, kept for 12 hours (at most 2000 entries, then cleared). */
export class GeocodeCache {
  private static readonly AGE_MS = 12 * 3_600_000;
  private static readonly MAX_ENTRIES = 2000;
  private readonly entries = new Map<
    string,
    { at: number; results: GeocodeResult[] }
  >();

  get(key: string): GeocodeResult[] | undefined {
    const entry = this.entries.get(key);
    return entry && Date.now() - entry.at < GeocodeCache.AGE_MS
      ? entry.results
      : undefined;
  }

  set(key: string, results: GeocodeResult[]): void {
    if (this.entries.size > GeocodeCache.MAX_ENTRIES) {
      this.entries.clear();
    }
    this.entries.set(key, { at: Date.now(), results });
  }
}

/** At most `count` holders at once; the others wait in order. */
export class Semaphore {
  private readonly waiting: Array<() => void> = [];

  constructor(private available: number) {}

  async run<T>(work: () => Promise<T>): Promise<T> {
    if (this.available > 0) {
      this.available--;
    } else {
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    }
    try {
      return await work();
    } finally {
      const next = this.waiting.shift();
      if (next) {
        next();
      } else {
        this.available++;
      }
    }
  }
}

export const USER_AGENT = 'spect-backend-geocoder/1.0';

export const baseUrl = (value: string): string =>
  `${value.replace(/\/+$/, '')}/`;
