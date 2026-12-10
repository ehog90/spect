/**
 * Dates in the JSON of the tools, written the way System.Text.Json wrote them for the .NET server, so clients
 * (the chat, the UI) see the same strings: the fraction of the second without trailing zeros (left out when zero),
 * then `Z` for a UTC DateTime or `+00:00` for a DateTimeOffset.
 */
const isoWithoutZeroFraction = (date: Date): string => {
  const iso = date.toISOString(); // 2026-12-09T15:00:00.000Z
  const [seconds, fraction] = iso.slice(0, -1).split('.');
  const trimmed = (fraction ?? '').replace(/0+$/, '');
  return trimmed.length > 0 ? `${seconds}.${trimmed}` : seconds;
};

/** The .NET default DateTime (a missing date), as System.Text.Json wrote it. */
const DEFAULT_DATE_TIME = '0001-01-01T00:00:00';

/** A UTC DateTime: `2026-12-09T14:51:21.831Z`; a missing date is the .NET default `0001-01-01T00:00:00`. */
export const utcDateTime = (date: Date | null | undefined): string =>
  date ? `${isoWithoutZeroFraction(new Date(date))}Z` : DEFAULT_DATE_TIME;

/** A DateTimeOffset in UTC: `2026-12-09T14:51:21.831+00:00`. */
export const utcDateTimeOffset = (date: Date): string =>
  `${isoWithoutZeroFraction(date)}+00:00`;

/** Ordinal string comparison (UTF-16 code units), as StringComparer.Ordinal. */
export const ordinal = (a: string, b: string): number =>
  a < b ? -1 : a > b ? 1 : 0;
