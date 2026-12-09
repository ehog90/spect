/** Ticks (100 ns) between 0001-01-01 and the Unix epoch, as .NET counts them. */
const EPOCH_TICKS = 621_355_968_000_000_000n;
const TICKS_PER_MS = 10_000n;
const MAX_TICKS = 3_155_378_975_999_999_999n; // DateTime.MaxValue.Ticks

/**
 * Keyset cursor of the comment pages: the time and Disqus ID of the last comment, as `"{ticks}|{disqusId}"` in
 * URL-safe base64 without padding. Compatible with the cursors of the .NET server.
 */
export type ChronologyCursor = { time: Date; disqusId: string };

export const encodeChronologyCursor = (cursor: ChronologyCursor): string => {
  const ticks = BigInt(cursor.time.getTime()) * TICKS_PER_MS + EPOCH_TICKS;
  return Buffer.from(`${ticks}|${cursor.disqusId}`, 'utf8')
    .toString('base64')
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
};

/** The cursor, or null when the value is not one. */
export const parseChronologyCursor = (
  value: string,
): ChronologyCursor | null => {
  let base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  base64 = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64) || base64.length % 4 !== 0) {
    return null;
  }
  const raw = Buffer.from(base64, 'base64').toString('utf8');
  const separator = raw.indexOf('|');
  if (separator < 0) {
    return null;
  }
  const ticksText = raw.slice(0, separator);
  const disqusId = raw.slice(separator + 1);
  if (disqusId.length === 0 || !/^[+-]?\d+$/.test(ticksText.trim())) {
    return null;
  }
  const ticks = BigInt(ticksText.trim());
  if (ticks < 0n || ticks > MAX_TICKS) {
    return null;
  }
  return {
    time: new Date(Number((ticks - EPOCH_TICKS) / TICKS_PER_MS)),
    disqusId,
  };
};
