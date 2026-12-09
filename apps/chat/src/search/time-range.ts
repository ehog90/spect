/** The 31-day cap of the range queries (the same as the range endpoints of the API and the MCP tools). */
const MAX_WINDOW_HOURS = 31 * 24;

/** A bad lastHours / from / to; the message is for Claude. */
export class TimeRangeError extends Error {}

/** A `DateTimeOffset`: the instant and the offset it was given with (minutes east of UTC). */
export type Instant = { date: Date; offsetMinutes: number };

/**
 * Time window of a range query: lastHours (default 24) or from/to, at most 31 days. A date keeps the offset it was
 * written with, as the .NET `DateTimeOffset` does.
 */
export const resolveTimeRange = (
  lastHours: number | null,
  from: string | null,
  to: string | null,
): { from: Instant; to: Instant } => {
  const now = new Date();
  if (from === null && to === null) {
    const hours = lastHours ?? 24;
    if (hours <= 0 || hours > MAX_WINDOW_HOURS) {
      throw new TimeRangeError(
        `lastHours must be greater than 0 and at most ${MAX_WINDOW_HOURS}.`,
      );
    }
    return {
      from: {
        date: new Date(now.getTime() - hours * 3_600_000),
        offsetMinutes: 0,
      },
      to: { date: now, offsetMinutes: 0 },
    };
  }
  if (lastHours !== null) {
    throw new TimeRangeError('Use either lastHours or from/to, not both.');
  }
  if (from === null) {
    throw new TimeRangeError('from is required when to is given.');
  }
  const start = parse(from, 'from');
  const end = to === null ? { date: now, offsetMinutes: 0 } : parse(to, 'to');
  if (start.date >= end.date) {
    throw new TimeRangeError('from must be earlier than to.');
  }
  if (
    end.date.getTime() - start.date.getTime() >
    MAX_WINDOW_HOURS * 3_600_000
  ) {
    throw new TimeRangeError(
      `The window must not exceed ${MAX_WINDOW_HOURS / 24} days.`,
    );
  }
  return { from: start, to: end };
};

// Values without an offset are read as UTC.
const parse = (value: string, name: string): Instant => {
  const text = value.trim();
  const offset = /([zZ]|([+-])(\d{2}):?(\d{2}))$/.exec(text);
  const date = new Date(
    offset
      ? text
      : /^\d{4}-\d{2}-\d{2}$/.test(text)
        ? `${text}T00:00:00Z`
        : `${text}Z`,
  );
  if (Number.isNaN(date.getTime())) {
    throw new TimeRangeError(
      `${name} must be an ISO 8601 date-time, for example 2026-11-26T10:00:00Z.`,
    );
  }
  const offsetMinutes =
    offset && offset[2]
      ? (offset[2] === '-' ? -1 : 1) *
        (Number(offset[3]) * 60 + Number(offset[4]))
      : 0;
  return { date, offsetMinutes };
};
