/** .NET ticks (100 ns since 0001-01-01) of the Unix epoch. */
const EPOCH_TICKS = 621_355_968_000_000_000n;
const TICKS_PER_MS = 10_000n;
/** `DateTime.MaxValue.Ticks`. */
const MAX_TICKS = 3_155_378_975_999_999_999n;

/**
 * Keyset cursor of the newest-first comment lists: the (time, disqusId) of the last comment of a page, encoded as
 * URL-safe base64 of `<.NET ticks>|<disqusId>`, so cursors stay compatible with the API and the former server.
 */
export class ChronologyCursor {
  constructor(
    readonly time: Date,
    readonly disqusId: string,
  ) {}

  static from(body: { time: Date; disqusId: string }): ChronologyCursor {
    return new ChronologyCursor(new Date(body.time), body.disqusId);
  }

  encode(): string {
    const ticks = BigInt(this.time.getTime()) * TICKS_PER_MS + EPOCH_TICKS;
    return Buffer.from(`${ticks}|${this.disqusId}`, 'utf8')
      .toString('base64')
      .replace(/=+$/, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  }

  /** Null when the value is not a cursor. */
  static tryParse(value: string): ChronologyCursor | null {
    let base64 = value.replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, '');
    base64 = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      '=',
    );
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) {
      return null;
    }
    const raw = Buffer.from(base64, 'base64').toString('utf8');
    const separator = raw.indexOf('|');
    if (separator < 0) {
      return null;
    }
    const tickText = raw.slice(0, separator).trim();
    const disqusId = raw.slice(separator + 1);
    if (disqusId.length === 0 || !/^[+-]?\d{1,19}$/.test(tickText)) {
      return null;
    }
    const ticks = BigInt(tickText);
    if (ticks < 0n || ticks > MAX_TICKS) {
      return null;
    }
    // Floor to whole milliseconds (BSON dates have millisecond precision).
    const sinceEpoch = ticks - EPOCH_TICKS;
    let ms = sinceEpoch / TICKS_PER_MS;
    if (sinceEpoch % TICKS_PER_MS < 0n) {
      ms -= 1n;
    }
    return new ChronologyCursor(new Date(Number(ms)), disqusId);
  }
}
