/** A place Claude found in a comment, before geocoding. */
export type ExtractedPlace = {
  label: string;
  query: string;
  /** Other spellings to geocode, in order, when the query finds nothing. */
  alternatives: string[];
  countryCode: string | null;
  zoom: number;
  approximate: boolean;
};

/** More places than this in one comment is a list or spam; the rest is dropped. */
export const MAX_PLACES = 20;
/** Alternative queries kept per place; each is another geocoder call. */
export const MAX_ALTERNATIVES = 3;
const MAX_QUERY_LENGTH = 200;
const DEFAULT_ZOOM = 12;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const textOf = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;

const queryOf = (value: unknown): string | null => {
  const query = textOf(value);
  return query !== null && query.length <= MAX_QUERY_LENGTH ? query : null;
};

/** The usable alternatives, without repeats and without the query itself. */
const alternativesOf = (value: unknown, query: string): string[] => {
  const seen = new Set([query.toLowerCase()]);
  const alternatives: string[] = [];
  for (const item of Array.isArray(value) ? value : []) {
    const alternative = queryOf(item);
    if (alternative !== null && !seen.has(alternative.toLowerCase())) {
      seen.add(alternative.toLowerCase());
      alternatives.push(alternative);
    }
  }
  return alternatives.slice(0, MAX_ALTERNATIVES);
};

/**
 * Reads the JSON Claude answered with (fences and text around it are tolerated). Bad and repeated entries are
 * dropped; null when the answer is not the expected JSON at all.
 */
export const parsePlaces = (answer: string): ExtractedPlace[] | null => {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start < 0 || end <= start) {
    return null;
  }
  let root: unknown;
  try {
    root = JSON.parse(answer.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!isObject(root) || !Array.isArray(root.places)) {
    return null;
  }
  const places = new Map<string, ExtractedPlace>();
  for (const item of root.places as unknown[]) {
    if (!isObject(item)) {
      continue;
    }
    const query = queryOf(item.query);
    if (query === null) {
      continue;
    }
    const key = query.toLowerCase();
    if (places.has(key)) {
      continue;
    }
    const code = textOf(item.countryCode)?.toLowerCase() ?? '';
    places.set(key, {
      label: textOf(item.label) ?? query,
      query,
      alternatives: alternativesOf(item.alternatives, query),
      countryCode: /^[a-z]{2}$/.test(code) ? code : null,
      zoom:
        typeof item.zoom === 'number' && Number.isFinite(item.zoom)
          ? Math.min(Math.max(Math.round(item.zoom), 3), 18)
          : DEFAULT_ZOOM,
      approximate: item.approximate === true,
    });
  }
  return [...places.values()].slice(0, MAX_PLACES);
};
