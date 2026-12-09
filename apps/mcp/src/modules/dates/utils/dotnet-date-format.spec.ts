import { ArgumentError } from '../../../common/errors/mcp-errors';
import { formatDate } from '../tools/date.tools';
import {
  CultureNotFoundError,
  formatDateTimeOffset,
  getCulture,
  normalizeDotnetDateTime,
  parseDateTimeOffset,
} from './dotnet-date-format';

// Expected values are the responses of the .NET format_date (TZ=Europe/Budapest).
const format = (
  isoDate: string,
  language: string | null,
  pattern: string | null,
  timeZone: string | null = null,
) => {
  const value = parseDateTimeOffset(isoDate);
  if (!value) {
    throw new Error(`unparsable ${isoDate}`);
  }
  return formatDate(value, language, pattern, timeZone);
};

describe('formatDate', () => {
  it.each([
    ['hu', 'f', '2026. november 26., csütörtök 11:00'],
    ['hu', 'D', '2026. november 26., csütörtök'],
    ['hu', 'g', '2026. 11. 26. 11:00'],
    ['hu', 'M', 'november 26.'],
    ['hu', 'y', '2026. november'],
    ['hu', 'MMMM d', 'november 26'],
    ['hu', 'O', '2026-11-26T11:00:00.0000000+01:00'],
    ['hu', 'r', 'Thu, 26 Nov 2026 10:00:00 GMT'],
    ['hu', 's', '2026-11-26T11:00:00'],
    ['hu', 'u', '2026-11-26 10:00:00Z'],
  ])(
    'formats 2026-11-26T10:00:00Z for %s with %s',
    (language, pattern, expected) => {
      expect(format('2026-11-26T10:00:00Z', language, pattern)).toEqual({
        formatted: expected,
        language,
        format: pattern,
        iso: '2026-11-26T11:00:00.0000000+01:00',
      });
    },
  );

  it.each([
    ['en-US', 'f', 'Sunday, May 3, 2026 4:05\u202fPM'],
    ['en-US', 'g', '5/3/2026 4:05\u202fPM'],
    ['pl', 'D', 'niedziela, 3 maja 2026'],
    ['pl', 'M', '3 maja'],
    ['pl', 'g', '3.05.2026 16:05'],
    ['ru', 'D', 'воскресенье, 3 мая 2026\u202fг.'],
    ['ru', 'g', '03.05.2026 16:05'],
    ['ja', 'f', '2026年5月3日 日曜日 16:05'],
    ['ja', 'g', '2026/05/03 16:05'],
  ])(
    'formats a summer date for %s with %s (genitive months, DST; U+202F as ICU)',
    (language, pattern, expected) => {
      const result = format('2026-05-03T14:05:09.25Z', language, pattern);
      expect(result.formatted).toBe(expected);
      expect(result.iso).toBe('2026-05-03T16:05:09.2500000+02:00');
    },
  );

  it('defaults a blank pattern to f and the time zone to Europe/Budapest', () => {
    expect(format('2026-11-26T10:00:00Z', 'hu', ' ').format).toBe('f');
    expect(format('2026-11-26T10:00:00Z', 'hu', null, 'UTC').iso).toBe(
      '2026-11-26T10:00:00.0000000+00:00',
    );
  });

  it('rejects an unknown language, time zone or format', () => {
    expect(() => format('2026-11-26T10:00:00Z', 'not a tag', null)).toThrow(
      ArgumentError,
    );
    expect(() =>
      format('2026-11-26T10:00:00Z', 'hu', null, 'Mars/Base'),
    ).toThrow(
      "Unknown time zone 'Mars/Base'. Use an IANA ID such as Europe/Budapest.",
    );
    expect(() => format('2026-11-26T10:00:00Z', 'hu', 'U')).toThrow(
      "'U' is not a valid date format.",
    );
  });
});

describe('getCulture', () => {
  it('finds cultures case-insensitively and falls back for unknown well-formed tags', () => {
    expect(getCulture('EN-us').name).toBe('en-US');
    expect(getCulture(null).name).toBe('');
    expect(() => getCulture('not a tag')).toThrow(CultureNotFoundError);
  });
});

const iso = (text: string) => {
  const value = parseDateTimeOffset(text);
  return value && formatDateTimeOffset(value, 'O', getCulture(null));
};

describe('parseDateTimeOffset', () => {
  it('reads the forms DateTimeOffset.TryParse accepts', () => {
    expect(iso('2026-11-26T10:00:00Z')).toBe(
      '2026-11-26T10:00:00.0000000+00:00',
    );
    expect(iso('2026-11-26T10:00:00.123456789+02:00')).toBe(
      '2026-11-26T10:00:00.1234568+02:00',
    );
    expect(iso('not a date')).toBeNull();
  });
});

describe('normalizeDotnetDateTime', () => {
  it('trims the trailing zeros of the fraction and keeps Z or no offset', () => {
    expect(normalizeDotnetDateTime('2026-11-26T10:00:00.5000000Z')).toBe(
      '2026-11-26T10:00:00.5Z',
    );
    expect(normalizeDotnetDateTime('2026-11-26T10:00:00')).toBe(
      '2026-11-26T10:00:00',
    );
    expect(normalizeDotnetDateTime('soon')).toBe('soon');
  });
});
