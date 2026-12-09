import { CULTURES, type CultureDateData } from './cultures';

/**
 * .NET date formatting (DateTimeOffset.ToString(format, culture)) for the tools that return formatted dates, so the
 * answers read the same as with the .NET server: the standard formats (d, D, f, F, g, G, M, O, R, s, t, T, u, Y) and
 * the custom patterns (yyyy, MMMM, dddd, HH, %x, quoted literals, ...), with the culture data dumped from .NET.
 */

/** A point in time with the 100 ns precision of .NET and an offset from UTC. */
export type DotnetDateTimeOffset = {
  /** Whole seconds since 1970-01-01T00:00:00Z. */
  epochSeconds: number;
  /** Fraction of the second in 100 ns units (0-9 999 999). */
  ticks: number;
  /** Offset from UTC in minutes. */
  offsetMinutes: number;
};

/** A culture as .NET resolves it: its name (empty for the invariant culture) and its date formatting data. */
export type DotnetCulture = { name: string; data: CultureDateData };

export class DateFormatError extends Error {}
export class CultureNotFoundError extends Error {}
export class TimeZoneNotFoundError extends Error {}

const INVARIANT: DotnetCulture = { name: '', data: CULTURES[''] };
const CULTURE_KEYS = new Map(
  Object.keys(CULTURES).map((key) => [key.toLowerCase(), key]),
);

/** The tag syntax ICU accepts; .NET (ICU mode) throws CultureNotFoundException for anything else. */
const WELL_FORMED_TAG = /^[A-Za-z0-9]{2,8}([-_][A-Za-z0-9]{1,8})*$/;

/**
 * CultureInfo.GetCultureInfo(name): the invariant culture for an empty name, the known cultures by name (any case),
 * and, like ICU, an English-like culture under the given name for an unknown but well-formed tag.
 */
export const getCulture = (
  language: string | null | undefined,
): DotnetCulture => {
  if (language == null || language.trim().length === 0) {
    return INVARIANT;
  }
  const name = language.trim();
  if (!WELL_FORMED_TAG.test(name)) {
    throw new CultureNotFoundError(name);
  }
  const dashed = name.replaceAll('_', '-');
  const known = CULTURE_KEYS.get(dashed.toLowerCase());
  if (known) {
    return {
      name: name.includes('_') ? name.toLowerCase() : known,
      data: CULTURES[known],
    };
  }
  // A variant of a known culture (en-GB-oed) formats like the culture.
  const parts = dashed.split('-');
  const base =
    parts.length > 2
      ? CULTURE_KEYS.get(parts.slice(0, 2).join('-').toLowerCase())
      : undefined;
  return { name: canonicalName(name), data: CULTURES[base ?? '*'] };
};

/** The name .NET reports for a tag: language lower case, a four-letter script in title case, the rest upper case. */
const canonicalName = (name: string): string => {
  if (name.includes('_')) {
    return name.toLowerCase();
  }
  return name
    .split('-')
    .map((part, index) => {
      if (index === 0) {
        return part.toLowerCase();
      }
      if (part.length === 4 && /^[A-Za-z]+$/.test(part)) {
        return part[0].toUpperCase() + part.slice(1).toLowerCase();
      }
      return part.toUpperCase();
    })
    .join('-');
};

// DateTimeOffset.TryParse with the invariant culture and AssumeUniversal: the ISO 8601 forms, the invariant short
// forms (MM/dd/yyyy) and month names, with an optional time (12- or 24-hour) and offset.
const YEAR_FIRST =
  /^(\d{4})([-/.])(\d{1,2})(?:\2(\d{1,2}))?(?:(?:T|\s+)(.+))?$/;
const MONTH_DAY_YEAR = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?:\s+(.+))?$/;
const TIME =
  /^(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?(?:\s*(AM|PM))?(?:\s*(Z|[+-]\d{2}(?::?\d{2})?)|\s+(GMT))?$/i;
const TIME_ONLY = /^\d{1,2}:\d{2}/;
// Invariant month and day names: "Nov 26 2026", "Thursday, November 26, 2026 10:00", "26 Nov 2026", RFC 1123.
const DAY_NAME = '(?:((?:sun|mon|tue|wed|thu|fri|sat)[a-z]*),?\\s+)?';
const MONTH_FIRST = new RegExp(
  `^${DAY_NAME}([a-z]{3,9})\\.?\\s+(\\d{1,2}),?\\s+(\\d{4}|\\d{2})(?:,?\\s+(.+))?$`,
  'i',
);
const DAY_FIRST = new RegExp(
  `^${DAY_NAME}(\\d{1,2})\\s+([a-z]{3,9})\\.?,?\\s+(\\d{4}|\\d{2})(?:,?\\s+(.+))?$`,
  'i',
);

/** The month of an invariant month name or its abbreviation (any case); 0 when it is not one. */
const monthOfName = (name: string): number => {
  const lower = name.toLowerCase();
  const index = INVARIANT.data.months.findIndex(
    (month, i) =>
      month.toLowerCase() === lower ||
      INVARIANT.data.abbreviatedMonths[i].toLowerCase() === lower,
  );
  return index + 1;
};

/** The day of the week (0 = Sunday) of an invariant day name or its abbreviation (any case); -1 otherwise. */
const dayOfName = (name: string): number => {
  const lower = name.toLowerCase();
  return INVARIANT.data.days.findIndex(
    (day, i) =>
      day.toLowerCase() === lower ||
      INVARIANT.data.abbreviatedDays[i].toLowerCase() === lower,
  );
};

/** A two-digit year of the Gregorian calendar (TwoDigitYearMax 2049). */
const fullYear = (text: string): number => {
  const year = Number(text);
  return text.length > 2 ? year : year <= 49 ? 2000 + year : 1900 + year;
};

/** Today's date in the time zone of the process, which .NET uses for a time without a date. */
const today = (): { year: number; month: number; day: number } => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    })
      .formatToParts(new Date())
      .map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
  };
};

/** Parses an ISO 8601 date or date-time; a value without an offset is UTC. Null when it is not a date. */
export const parseDateTimeOffset = (
  text: string,
): DotnetDateTimeOffset | null => {
  const value = text.trim();
  let year: number;
  let month: number;
  let day: number;
  let dayName: string | undefined;
  let rest: string | undefined;
  let match: RegExpExecArray | null;
  if ((match = YEAR_FIRST.exec(value))) {
    // yyyy-MM (without a day) is ISO only.
    if (
      match[4] === undefined &&
      (match[2] !== '-' || match[5] !== undefined)
    ) {
      return null;
    }
    [year, month, day] = [
      Number(match[1]),
      Number(match[3]),
      Number(match[4] ?? 1),
    ];
    rest = match[5];
  } else if ((match = MONTH_DAY_YEAR.exec(value))) {
    [month, day, year] = [
      Number(match[1]),
      Number(match[2]),
      fullYear(match[3]),
    ];
    rest = match[4];
  } else if ((match = MONTH_FIRST.exec(value))) {
    [dayName, month, day, year] = [
      match[1],
      monthOfName(match[2]),
      Number(match[3]),
      fullYear(match[4]),
    ];
    rest = match[5];
  } else if ((match = DAY_FIRST.exec(value))) {
    [dayName, day, month, year] = [
      match[1],
      Number(match[2]),
      monthOfName(match[3]),
      fullYear(match[4]),
    ];
    rest = match[5];
  } else if (TIME_ONLY.test(value)) {
    ({ year, month, day } = today());
    rest = value;
  } else {
    return null;
  }
  if (
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month)
  ) {
    return null;
  }
  if (
    dayName !== undefined &&
    dayOfName(dayName) !==
      new Date(utcSeconds(year, month, day, 0, 0, 0) * 1000).getUTCDay()
  ) {
    // A day name that does not match the date.
    return null;
  }
  let [hour, minute, second, ticks, offsetMinutes] = [0, 0, 0, 0, 0];
  if (rest !== undefined) {
    const time = TIME.exec(rest.trim());
    if (!time) {
      return null;
    }
    hour = Number(time[1]);
    minute = Number(time[2]);
    second = Number(time[3] ?? 0);
    // More than 7 digits are rounded to 100 ns.
    ticks = time[4] ? Math.round(Number(`0.${time[4]}`) * 10_000_000) : 0;
    const designator = time[5]?.toUpperCase();
    if (designator !== undefined) {
      if (hour < 1 || hour > 12) {
        return null;
      }
      hour = (hour % 12) + (designator === 'PM' ? 12 : 0);
    }
    // 24:00:00 is the midnight that ends the day.
    if (
      minute > 59 ||
      second > 59 ||
      hour > 24 ||
      (hour === 24 && (minute > 0 || second > 0 || ticks > 0))
    ) {
      return null;
    }
    const offset = time[6];
    if (offset && offset.toUpperCase() !== 'Z') {
      const digits = offset.slice(1).replace(':', '');
      const hours = Number(digits.slice(0, 2));
      const minutes = Number(digits.slice(2) || 0);
      if (hours > 14 || minutes > 59) {
        return null;
      }
      offsetMinutes = (offset[0] === '-' ? -1 : 1) * (hours * 60 + minutes);
    }
  }
  let wall = utcSeconds(year, month, day, hour, minute, second);
  if (ticks >= 10_000_000) {
    ticks -= 10_000_000;
    wall += 1;
  }
  return { epochSeconds: wall - offsetMinutes * 60, ticks, offsetMinutes };
};

/** The same instant with the offset of the IANA time zone at that instant (TimeZoneInfo.ConvertTime). */
export const convertToTimeZone = (
  value: DotnetDateTimeOffset,
  timeZone: string,
): DotnetDateTimeOffset => {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      era: 'short',
    });
  } catch {
    throw new TimeZoneNotFoundError(timeZone);
  }
  const parts = Object.fromEntries(
    format
      .formatToParts(new Date(value.epochSeconds * 1000))
      .map((part) => [part.type, part.value]),
  );
  const year =
    parts.era === 'BC' || parts.era === 'B'
      ? 1 - Number(parts.year)
      : Number(parts.year);
  const wall = utcSeconds(
    year,
    Number(parts.month),
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return {
    ...value,
    offsetMinutes: Math.round((wall - value.epochSeconds) / 60),
  };
};

/** DateTimeOffset.ToString(format, culture). Throws {@link DateFormatError} for an invalid format. */
export const formatDateTimeOffset = (
  value: DotnetDateTimeOffset,
  format: string,
  culture: DotnetCulture,
): string => {
  const data = culture.data;
  if (format.length === 1) {
    switch (format) {
      case 'd':
        return formatCustom(value, data.shortDate, data);
      case 'D':
        return formatCustom(value, data.longDate, data);
      case 'f':
        return formatCustom(value, `${data.longDate} ${data.shortTime}`, data);
      case 'F':
        return formatCustom(value, data.fullDateTime, data);
      case 'g':
        return formatCustom(value, `${data.shortDate} ${data.shortTime}`, data);
      case 'G':
        return formatCustom(value, `${data.shortDate} ${data.longTime}`, data);
      case 'm':
      case 'M':
        return formatCustom(value, data.monthDay, data);
      case 'o':
      case 'O':
        return formatCustom(
          value,
          "yyyy'-'MM'-'dd'T'HH':'mm':'ss.fffffffzzz",
          INVARIANT.data,
        );
      case 'r':
      case 'R':
        return formatCustom(
          toUtc(value),
          "ddd, dd MMM yyyy HH':'mm':'ss 'GMT'",
          INVARIANT.data,
        );
      case 's':
        return formatCustom(
          value,
          "yyyy'-'MM'-'dd'T'HH':'mm':'ss",
          INVARIANT.data,
        );
      case 't':
        return formatCustom(value, data.shortTime, data);
      case 'T':
        return formatCustom(value, data.longTime, data);
      case 'u':
        return formatCustom(
          toUtc(value),
          "yyyy'-'MM'-'dd HH':'mm':'ss'Z'",
          INVARIANT.data,
        );
      case 'y':
      case 'Y':
        return formatCustom(value, data.yearMonth, data);
      default:
        // 'U' is not supported for DateTimeOffset, like any other single letter.
        throw new DateFormatError(format);
    }
  }
  return formatCustom(value, format, data);
};

const toUtc = (value: DotnetDateTimeOffset): DotnetDateTimeOffset => ({
  ...value,
  offsetMinutes: 0,
});

type Wall = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dayOfWeek: number;
};

const wallClock = (value: DotnetDateTimeOffset): Wall => {
  const date = new Date((value.epochSeconds + value.offsetMinutes * 60) * 1000);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
    second: date.getUTCSeconds(),
    dayOfWeek: date.getUTCDay(),
  };
};

const pad = (value: number, length: number): string =>
  String(value).padStart(length, '0');

const repeatCount = (format: string, index: number): number => {
  let end = index + 1;
  while (end < format.length && format[end] === format[index]) {
    end++;
  }
  return end - index;
};

/** DateTimeFormat.IsUseGenitiveForm: a day number (d or dd) before or after the month name. */
const useGenitiveForm = (
  format: string,
  index: number,
  length: number,
): boolean => {
  let i = index - 1;
  while (i >= 0 && format[i] !== 'd') {
    i--;
  }
  if (i >= 0) {
    let repeat = 0;
    while (--i >= 0 && format[i] === 'd') {
      repeat++;
    }
    if (repeat <= 1) {
      return true;
    }
  }
  i = index + length;
  while (i < format.length && format[i] !== 'd') {
    i++;
  }
  if (i < format.length) {
    let repeat = 0;
    while (++i < format.length && format[i] === 'd') {
      repeat++;
    }
    if (repeat <= 1) {
      return true;
    }
  }
  return false;
};

const formatOffset = (offsetMinutes: number, count: number): string => {
  const sign = offsetMinutes < 0 ? '-' : '+';
  const total = Math.abs(offsetMinutes);
  const hours = Math.floor(total / 60);
  if (count <= 1) {
    return `${sign}${hours}`;
  }
  if (count === 2) {
    return `${sign}${pad(hours, 2)}`;
  }
  return `${sign}${pad(hours, 2)}:${pad(total % 60, 2)}`;
};

/** A quoted literal starting at index: the text and the length consumed, backslash escapes included. */
const quotedLiteral = (
  format: string,
  index: number,
): { text: string; length: number } => {
  const quote = format[index];
  let text = '';
  let i = index + 1;
  while (i < format.length) {
    const c = format[i];
    if (c === quote) {
      return { text, length: i - index + 1 };
    }
    if (c === '\\') {
      if (i + 1 >= format.length) {
        throw new DateFormatError(format);
      }
      text += format[i + 1];
      i += 2;
      continue;
    }
    text += c;
    i++;
  }
  throw new DateFormatError(format);
};

const formatCustom = (
  value: DotnetDateTimeOffset,
  format: string,
  data: CultureDateData,
): string => {
  const wall = wallClock(value);
  let result = '';
  let i = 0;
  while (i < format.length) {
    const c = format[i];
    let length: number;
    switch (c) {
      case 'g':
        length = repeatCount(format, i);
        result += data.era;
        break;
      case 'h': {
        length = repeatCount(format, i);
        const hour = wall.hour % 12 === 0 ? 12 : wall.hour % 12;
        result += length === 1 ? String(hour) : pad(hour, 2);
        break;
      }
      case 'H':
        length = repeatCount(format, i);
        result += length === 1 ? String(wall.hour) : pad(wall.hour, 2);
        break;
      case 'm':
        length = repeatCount(format, i);
        result += length === 1 ? String(wall.minute) : pad(wall.minute, 2);
        break;
      case 's':
        length = repeatCount(format, i);
        result += length === 1 ? String(wall.second) : pad(wall.second, 2);
        break;
      case 'f':
      case 'F': {
        length = repeatCount(format, i);
        if (length > 7) {
          throw new DateFormatError(format);
        }
        const digits = pad(
          Math.floor(value.ticks / 10 ** (7 - length)),
          length,
        );
        if (c === 'f') {
          result += digits;
        } else {
          const trimmed = digits.replace(/0+$/, '');
          if (trimmed.length > 0) {
            result += trimmed;
          } else if (result.endsWith('.')) {
            result = result.slice(0, -1);
          }
        }
        break;
      }
      case 't': {
        length = repeatCount(format, i);
        const designator = wall.hour < 12 ? data.am : data.pm;
        result += length === 1 ? designator.slice(0, 1) : designator;
        break;
      }
      case 'd':
        length = repeatCount(format, i);
        if (length <= 2) {
          result += length === 1 ? String(wall.day) : pad(wall.day, 2);
        } else {
          result += (length === 3 ? data.abbreviatedDays : data.days)[
            wall.dayOfWeek
          ];
        }
        break;
      case 'M':
        length = repeatCount(format, i);
        if (length <= 2) {
          result += length === 1 ? String(wall.month) : pad(wall.month, 2);
        } else {
          const genitive = useGenitiveForm(format, i, length);
          const names =
            length === 3
              ? ((genitive ? data.abbreviatedGenitiveMonths : undefined) ??
                data.abbreviatedMonths)
              : ((genitive ? data.genitiveMonths : undefined) ?? data.months);
          result += names[wall.month - 1];
        }
        break;
      case 'y':
        length = repeatCount(format, i);
        if (length <= 2) {
          result +=
            length === 1 ? String(wall.year % 100) : pad(wall.year % 100, 2);
        } else {
          result += pad(wall.year, length);
        }
        break;
      case 'z':
        length = repeatCount(format, i);
        result += formatOffset(value.offsetMinutes, length);
        break;
      case 'K':
        length = 1;
        result += formatOffset(value.offsetMinutes, 3);
        break;
      case ':':
        length = 1;
        result += data.timeSeparator;
        break;
      case '/':
        length = 1;
        result += data.dateSeparator;
        break;
      case "'":
      case '"': {
        const literal = quotedLiteral(format, i);
        length = literal.length;
        result += literal.text;
        break;
      }
      case '%': {
        const next = format[i + 1];
        if (next === undefined || next === '%') {
          throw new DateFormatError(format);
        }
        result += formatCustom(value, next, data);
        length = 2;
        break;
      }
      case '\\':
        if (i + 1 >= format.length) {
          throw new DateFormatError(format);
        }
        result += format[i + 1];
        length = 2;
        break;
      default:
        length = 1;
        result += c;
    }
    i += length;
  }
  return result;
};

const DATE_TIME_TEXT =
  /^\s*\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?\s*$/i;

/**
 * A DateTime read from JSON and written again, as System.Text.Json does it: UTC (Z) stays UTC, a value without an
 * offset stays without one, a value with an offset becomes the local time of the process with the local offset;
 * the fraction of the second loses its trailing zeros. Text that is not such a date-time is returned unchanged.
 */
export const normalizeDotnetDateTime = (text: string): string => {
  const match = DATE_TIME_TEXT.exec(text);
  const value = match ? parseDateTimeOffset(text) : null;
  if (!match || !value) {
    return text;
  }
  const suffix = match[1];
  let shown = value;
  let zone = '';
  if (suffix !== undefined && suffix.toUpperCase() === 'Z') {
    zone = 'Z';
  } else if (suffix !== undefined) {
    shown = convertToTimeZone(
      value,
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
    zone = formatOffset(shown.offsetMinutes, 3);
  }
  const fraction = pad(shown.ticks, 7).replace(/0+$/, '');
  return (
    formatCustom(shown, "yyyy'-'MM'-'dd'T'HH':'mm':'ss", INVARIANT.data) +
    (fraction ? `.${fraction}` : '') +
    zone
  );
};

const daysInMonth = (year: number, month: number): number => {
  const date = new Date(0);
  date.setUTCFullYear(year, month, 0);
  return date.getUTCDate();
};

const utcSeconds = (
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): number => {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  return date.getTime() / 1000;
};
