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

/** Photon names places in these languages only (plus the local name by default); Hungarian is not among them. */
const LANGUAGES = new Set(['en', 'de', 'fr']);

/**
 * Forward geocoding with Photon (OpenStreetMap data, base address from PHOTON_URL, the public Komoot instance by
 * default). It has no one-request-per-second rule, so requests run in parallel (at most 4 at once). Photon always
 * returns its nearest fuzzy match, even for a street it does not know, so a match whose name does not contain the
 * first part of the query as whole words ("Bécs" is not "Becskeháza") is dropped: the geocoder chain then falls back
 * to the next geocoder (Nominatim), which says "not found" honestly.
 */
export class PhotonGeocoder implements Geocoder {
  static readonly geocoderName = 'photon';
  readonly name = PhotonGeocoder.geocoderName;

  private readonly gate = new Semaphore(4);
  private readonly cache = new GeocodeCache();
  private readonly http: AxiosInstance;

  constructor(url = process.env.PHOTON_URL ?? 'https://photon.komoot.io') {
    this.http = axios.create({
      baseURL: baseUrl(url),
      timeout: 15_000,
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
    const countries = new Set(
      (countryCodes ?? '')
        .split(',')
        .map((code) => code.trim())
        .filter((code) => code.length > 0)
        .map((code) => code.toUpperCase()),
    );
    // The country filter is applied here, so ask for more matches to keep some after it.
    const ask =
      countries.size > 0 ? Math.min(limit * 4, 15) : Math.min(limit * 2, 10);
    const wantedLanguage = language?.trim().toLowerCase();
    const lang =
      wantedLanguage !== undefined && LANGUAGES.has(wantedLanguage)
        ? `&lang=${wantedLanguage}`
        : '';
    const url = `api/?limit=${ask}${lang}&q=${escapeDataString(query)}`;
    const body = await this.gate.run(async () => {
      const response = await this.http.get<string>(url);
      if (response.status < 200 || response.status >= 300) {
        throw new Error(
          `The geocoding service (Photon) returned ${response.status}.`,
        );
      }
      return response.data;
    });
    const results = parsePhoton(body, query, countries, limit);
    this.cache.set(key, results);
    return results;
  }
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const parsePhoton = (
  body: string,
  query: string,
  countries: Set<string>,
  limit: number,
): GeocodeResult[] => {
  const results: GeocodeResult[] = [];
  const seen = new Set<string>();
  const wanted = normalize(query.split(',')[0]);
  const document: unknown = JSON.parse(body);
  const features = isObject(document) ? document.features : undefined;
  if (!Array.isArray(features)) {
    return results;
  }
  for (const feature of features) {
    const props = isObject(feature) ? feature.properties : undefined;
    const geometry = isObject(feature) ? feature.geometry : undefined;
    const coordinates = isObject(geometry) ? geometry.coordinates : undefined;
    if (!isObject(props) || !isObject(geometry) || coordinates === undefined) {
      continue;
    }
    if (!Array.isArray(coordinates)) {
      // GetArrayLength of a non-array throws in .NET: the geocoder failed.
      throw new Error('Photon returned coordinates that are not an array.');
    }
    if (coordinates.length < 2) {
      continue;
    }
    if (
      typeof coordinates[0] !== 'number' ||
      typeof coordinates[1] !== 'number'
    ) {
      // TryGetDouble of a non-number element throws in .NET: the geocoder failed.
      throw new Error('Photon returned a coordinate that is not a number.');
    }
    let lon = coordinates[0];
    let lat = coordinates[1];
    const text = (name: string): string | null =>
      typeof props[name] === 'string' ? (props[name] as string) : null;

    const code = text('countrycode');
    if (
      countries.size > 0 &&
      (code === null || !countries.has(code.toUpperCase()))
    ) {
      continue;
    }
    const street = text('street');
    const name =
      text('name') ??
      (street === null
        ? null
        : `${street} ${text('housenumber') ?? ''}`.trim());
    const city = text('city') ?? text('county') ?? text('state');
    if (name === null) {
      continue;
    }
    // A fuzzy match for a place Photon does not know: the first part of the query is nowhere in it.
    const haystack = normalize(
      [name, street, city, text('district'), text('state'), text('country')]
        .map((part) => part ?? '')
        .join(' '),
    );
    if (wanted.length > 0 && !` ${haystack} `.includes(` ${wanted} `)) {
      continue;
    }
    lat = round4(lat);
    lon = round4(lon);
    if (seen.has(`${lat},${lon}`)) {
      continue;
    }
    seen.add(`${lat},${lon}`);
    const parts: string[] = [];
    for (const part of [name, city, text('country')]) {
      if (
        part !== null &&
        part.trim().length > 0 &&
        !parts.some((p) => p.toUpperCase() === part.toUpperCase())
      ) {
        parts.push(part);
      }
    }
    results.push({
      displayName: parts.join(', '),
      lat,
      lon,
      type: text('type') ?? text('osm_value'),
    });
    if (results.length === limit) {
      break;
    }
  }
  return results;
};

/** Lower case, no accents, letters and digits only, so "Bakács tér" and "bakacs ter" compare equal. */
export const normalize = (text: string): string => {
  let result = '';
  for (const c of text.normalize('NFD')) {
    if (/\p{Mn}/u.test(c)) {
      continue;
    }
    result += /[\p{L}\p{Nd}]/u.test(c) ? c.toLowerCase() : ' ';
  }
  return result
    .split(' ')
    .filter((part) => part.length > 0)
    .join(' ');
};
