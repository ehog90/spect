import { ArgumentError } from '../errors/mcp-errors';

/** The 31-day cap of the range queries (the same as the range endpoints of the API). */
export const MAX_WINDOW_MS = 31 * 24 * 3_600_000;

export type TimeRange = { from: Date; to: Date };

/** Time window of a range query: lastHours (default 24) or from/to, at most 31 days. */
export const resolveTimeRange = (
  lastHours: number | null | undefined,
  from: string | null | undefined,
  to: string | null | undefined,
): TimeRange => {
  const now = new Date();
  if (from == null && to == null) {
    const hours = lastHours ?? 24;
    if (hours <= 0 || hours * 3_600_000 > MAX_WINDOW_MS) {
      throw new ArgumentError(
        `lastHours must be greater than 0 and at most ${MAX_WINDOW_MS / 3_600_000}.`,
      );
    }
    return { from: new Date(now.getTime() - hours * 3_600_000), to: now };
  }
  if (lastHours != null) {
    throw new ArgumentError('Use either lastHours or from/to, not both.');
  }
  if (from == null) {
    throw new ArgumentError('from is required when to is given.');
  }
  const start = parseIsoDate(from, 'from');
  const end = to == null ? now : parseIsoDate(to, 'to');
  if (start >= end) {
    throw new ArgumentError('from must be earlier than to.');
  }
  if (end.getTime() - start.getTime() > MAX_WINDOW_MS) {
    throw new ArgumentError(
      `The window must not exceed ${MAX_WINDOW_MS / 86_400_000} days.`,
    );
  }
  return { from: start, to: end };
};

/** Parses an ISO 8601 date or date-time; a value without an offset is read as UTC. */
export const parseIsoDate = (value: string, name: string): Date => {
  const text = value.trim();
  const hasOffset = /([zZ]|[+-]\d{2}:?\d{2})$/.test(text);
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(text) || hasOffset ? text : `${text}Z`,
  );
  if (Number.isNaN(date.getTime())) {
    throw new ArgumentError(
      `${name} must be an ISO 8601 date-time, for example 2026-11-26T10:00:00Z.`,
    );
  }
  return date;
};
