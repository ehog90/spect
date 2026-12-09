const TICKS_PER_MS = 10_000n;
// .NET ticks (100 ns since 0001-01-01) at the Unix epoch.
const UNIX_EPOCH_TICKS = 621_355_968_000_000_000n;
const HAS_ZONE = /(Z|[+-]\d{2}:?\d{2})$/i;

/**
 * `before` cursor of `/api/comments/last-by-user-sse`: URL-safe base64 (no padding) of `<ticks>|<disqusId>`, where
 * ticks is the .NET tick count of the comment's UTC time. The server treats it as opaque, so it is never parsed back.
 */
export function buildBeforeCursor(time: Date | string, disqusId: string): string {
   // A time without an offset is UTC, not local.
   const ms = typeof time === 'string' ? Date.parse(HAS_ZONE.test(time) ? time : `${time}Z`) : time.getTime();
   const ticks = BigInt(ms) * TICKS_PER_MS + UNIX_EPOCH_TICKS;
   return btoa(`${ticks}|${disqusId}`).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}
