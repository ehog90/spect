import axios, { type AxiosInstance } from 'axios';

import {
  baseUrl,
  cacheKey,
  escapeDataString,
  GeocodeCache,
  type GeocodeResult,
  type Geocoder,
  round4,
  Semaphore,
  USER_AGENT,
} from './geocoder';

const MIN_INTERVAL_MS = 1100;
const NUMBER = /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/;

/**
 * Forward geocoding with the free OpenStreetMap Nominatim service (base address from NOMINATIM_URL, the public
 * instance by default). The public usage policy applies: at most one request per second, an identifying
 * User-Agent, and no repeated identical queries, so requests are serialised and answers are cached.
 */
export class NominatimGeocoder implements Geocoder {
  static readonly geocoderName = 'nominatim';
  readonly name = NominatimGeocoder.geocoderName;

  private readonly gate = new Semaphore(1);
  private lastRequest = 0;
  private readonly cache = new GeocodeCache();
  private readonly http: AxiosInstance;

  constructor(
    url = process.env.NOMINATIM_URL ?? 'https://nominatim.openstreetmap.org',
  ) {
    this.http = axios.create({
      baseURL: baseUrl(url),
      timeout: 20_000,
      headers: { 'User-Agent': USER_AGENT },
      validateStatus: () => true,
      responseType: 'text',
    });
  }

  async search(
    query: string,
    countryCodes: string | null,
    language: string | null,
    limit: number,
  ) {
    const key = cacheKey(query, countryCodes, language, limit);
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }
    const url =
      `search?format=jsonv2&addressdetails=0&limit=${limit}&q=${escapeDataString(query)}` +
      (countryCodes == null || countryCodes.trim().length === 0
        ? ''
        : `&countrycodes=${escapeDataString(countryCodes)}`) +
      (language == null || language.trim().length === 0
        ? ''
        : `&accept-language=${escapeDataString(language)}`);
    const body = await this.gate.run(async () => {
      const wait = MIN_INTERVAL_MS - (Date.now() - this.lastRequest);
      if (wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
      try {
        const response = await this.http.get<string>(url);
        if (response.status < 200 || response.status >= 300) {
          throw new Error(
            `The geocoding service (Nominatim) returned ${response.status}. Try again later.`,
          );
        }
        return response.data;
      } finally {
        this.lastRequest = Date.now();
      }
    });
    const results = parseNominatim(body);
    this.cache.set(key, results);
    return results;
  }
}

export const parseNominatim = (body: string): GeocodeResult[] => {
  const results: GeocodeResult[] = [];
  const seen = new Set<string>();
  const document: unknown = JSON.parse(body);
  if (!Array.isArray(document)) {
    return results;
  }
  for (const item of document) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      // TryGetProperty of a non-object throws in .NET: the geocoder failed.
      throw new Error('Nominatim returned an item that is not an object.');
    }
    const value = item as Record<string, unknown>;
    const number = (name: string): number | null =>
      typeof value[name] === 'string' && NUMBER.test(value[name] as string)
        ? Number(value[name])
        : null;
    const text = (name: string): string | null =>
      typeof value[name] === 'string' ? (value[name] as string) : null;
    let lat = number('lat');
    let lon = number('lon');
    if (lat === null || lon === null) {
      continue;
    }
    // 4 decimals are about 11 metres; matches that close are the same place for a map.
    lat = round4(lat);
    lon = round4(lon);
    if (seen.has(`${lat},${lon}`)) {
      continue;
    }
    seen.add(`${lat},${lon}`);
    results.push({
      displayName: shorten(text('display_name') ?? ''),
      lat,
      lon,
      type: text('type'),
    });
  }
  return results;
};

/**
 * Nominatim names list the whole hierarchy (street, district, city, county, region, postcode, country). Only the
 * first two parts and the country are kept, which is enough to tell places apart and to say where they are.
 */
export const shorten = (displayName: string): string => {
  const parts = displayName.split(', ').filter((part) => part.length > 0);
  return parts.length <= 4
    ? displayName
    : `${parts[0]}, ${parts[1]}, ${parts[parts.length - 1]}`;
};
