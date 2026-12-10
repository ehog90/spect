/**
 * JSON written the way System.Text.Json writes it with its default encoder, so the answers, the stored responses and
 * the stored Claude messages stay byte-compatible with what the .NET chat wrote: every character outside printable
 * ASCII, the HTML-sensitive characters (<, >, &, ', +, `) and the double quote are written as \uXXXX (upper-case hex);
 * backslash and the usual control characters use the short escapes. Values that are `undefined` are left out, as with
 * `JSON.stringify`.
 */
export const dotnetJson = (value: unknown): string => {
  const parts: string[] = [];
  write(value, parts);
  return parts.join('');
};

/** JSON text written as it is (a stored answer, which the .NET chat wrote with the same encoder). */
export class RawJson {
  constructor(readonly json: string) {}
}

const SHORT_ESCAPES: Record<string, string> = {
  '\\': '\\\\',
  '\b': '\\b',
  '\f': '\\f',
  '\n': '\\n',
  '\r': '\\r',
  '\t': '\\t',
};

const HTML_SENSITIVE = new Set(['"', '<', '>', '&', "'", '+', '`']);

export const dotnetString = (text: string): string => {
  let result = '"';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const code = text.charCodeAt(i);
    const short = SHORT_ESCAPES[char];
    if (short) {
      result += short;
    } else if (code < 0x20 || code > 0x7e || HTML_SENSITIVE.has(char)) {
      result += '\\u' + code.toString(16).toUpperCase().padStart(4, '0');
    } else {
      result += char;
    }
  }
  return result + '"';
};

const write = (value: unknown, parts: string[]): void => {
  if (value === null || value === undefined) {
    parts.push('null');
    return;
  }
  if (typeof value === 'string') {
    parts.push(dotnetString(value));
    return;
  }
  if (typeof value === 'number') {
    parts.push(Number.isFinite(value) ? String(value) : 'null');
    return;
  }
  if (typeof value === 'boolean') {
    parts.push(value ? 'true' : 'false');
    return;
  }
  if (value instanceof Date) {
    parts.push(dotnetString(value.toISOString()));
    return;
  }
  if (value instanceof RawJson) {
    parts.push(value.json);
    return;
  }
  if (Array.isArray(value)) {
    parts.push('[');
    value.forEach((item, index) => {
      if (index > 0) {
        parts.push(',');
      }
      write(item === undefined ? null : item, parts);
    });
    parts.push(']');
    return;
  }
  if (typeof value === 'object') {
    const json = (value as { toJSON?: () => unknown }).toJSON;
    if (typeof json === 'function') {
      write(json.call(value), parts);
      return;
    }
    parts.push('{');
    let first = true;
    for (const [key, item] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (item === undefined) {
        continue;
      }
      if (!first) {
        parts.push(',');
      }
      first = false;
      parts.push(dotnetString(key), ':');
      write(item, parts);
    }
    parts.push('}');
    return;
  }
  parts.push('null');
};

const pad = (value: number, length = 2): string =>
  String(value).padStart(length, '0');

/** `yyyy-MM-ddTHH:mm:ss` of the UTC time, with the milliseconds as System.Text.Json writes them (trailing zeros trimmed). */
const isoBase = (date: Date): string => {
  const base =
    `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
  const ms = date.getUTCMilliseconds();
  return ms === 0 ? base : `${base}.${pad(ms, 3).replace(/0+$/, '')}`;
};

/** `+hh:mm` / `-hh:mm` of an offset in minutes. */
const offsetText = (offsetMinutes: number): string => {
  const sign = offsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(offsetMinutes);
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
};

const shifted = (date: Date, offsetMinutes: number): Date =>
  new Date(date.getTime() + offsetMinutes * 60_000);

/**
 * A `DateTimeOffset` as System.Text.Json writes it: `2026-12-09T16:44:30.872+00:00`, the clock time at the given offset
 * (minutes east of UTC, 0 by default).
 */
export const jsonDateTimeOffset = (date: Date, offsetMinutes = 0): string =>
  `${isoBase(shifted(date, offsetMinutes))}${offsetText(offsetMinutes)}`;

/** A `DateTimeOffset` JSON value: System.Text.Json writes dates unescaped, so the `+` of the offset stays as it is. */
export const dateTimeOffsetValue = (date: Date, offsetMinutes = 0): RawJson =>
  new RawJson(`"${jsonDateTimeOffset(date, offsetMinutes)}"`);

/** A UTC `DateTime` as System.Text.Json writes it: `2026-12-09T16:44:30.872Z`. */
export const jsonUtcDateTime = (date: Date): string => `${isoBase(date)}Z`;

/** A `DateTime` of unspecified kind (for example `default(DateTime)`), without a zone suffix. */
export const jsonUnspecifiedDateTime = (date: Date): string => isoBase(date);

/** The round-trip ("O") format of a `DateTimeOffset`: `2026-12-09T16:44:30.8720000+00:00`. */
export const roundTripDateTimeOffset = (
  date: Date,
  offsetMinutes = 0,
): string => {
  const local = shifted(date, offsetMinutes);
  const base =
    `${pad(local.getUTCFullYear(), 4)}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}` +
    `T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:${pad(local.getUTCSeconds())}`;
  return `${base}.${pad(local.getUTCMilliseconds(), 3)}0000${offsetText(offsetMinutes)}`;
};

/** `default(DateTime)`: 0001-01-01T00:00:00. */
export const MIN_DATE = new Date(Date.UTC(1, 0, 1));
MIN_DATE.setUTCFullYear(1);

/** `Uri.EscapeDataString`: everything but the RFC 3986 unreserved characters is percent-encoded. */
export const escapeDataString = (text: string): string =>
  encodeURIComponent(text).replace(
    /[!'()*]/g,
    (char) => '%' + char.charCodeAt(0).toString(16).toUpperCase(),
  );
