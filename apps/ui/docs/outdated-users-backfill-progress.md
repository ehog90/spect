# Outdated users backfill progress (UI)

The user-worker refreshes outdated user data on a cron schedule. Progress reaches the UI over the `/live` Socket.IO gateway as the `outdated_users_backfill_progress` event. Nothing in the UI starts this run; it is triggered by the scheduler.

## Socket.IO

- Path: `/api/socket` (the client joins the `/live` namespace through `socket.io-client`, as in `LiveDataService`).
- Room: `outdated_users_backfill_progress`. `LiveDataService.startOutdatedUsersBackfillProgress()` joins it and `stopOutdatedUsersBackfillProgress()` leaves it. The service re-joins the room after a reconnect.
- Event: `outdated_users_backfill_progress`, payload `OutdatedUsersBackfillProgressMessage`.
- The latest snapshot is kept in `LiveDataService.outdatedUsersBackfillProgress` (a signal, `null` until the first event). It is cleared on disconnect.

## Message

```ts
type OutdatedUsersBackfillProgressMessage = {
  // ISO 8601 timestamp of when the check started inside the worker
  startedAt: string;
  // 'counting'    — published before the outdated users count runs; total is null
  // 'started'     — the count finished; total is set, processed/updated/failed are 0
  // 'in_progress' — emitted every 100 processed users
  // 'completed'   — emitted once after the last user; processed === updated + failed
  status: 'counting' | 'started' | 'in_progress' | 'completed';
  // Number of outdated users found at the start of the run. null until the count finishes.
  total: number | null;
  // Number of users processed so far (updated + failed)
  processed: number;
  // Number of users successfully refreshed
  updated: number;
  // Number of users whose refresh failed (skipped, retried on the next run)
  failed: number;
  // ISO 8601 timestamp of when this message was published
  updatedAt: string;
};
```

Messages are emitted in this order: `counting` → `started` → `in_progress` (every 100 processed users) → `completed`.

## Rendering rules

| Status        | Running? | Pill label    | Progress bar                         | `processed/total` shows |
|---------------|----------|---------------|--------------------------------------|--------------------------|
| `counting`    | yes      | `Számlálás…`  | indeterminate                        | `0/—`                    |
| `started`     | yes      | `Indítás…`    | indeterminate while `total` is 0     | `0/total`                |
| `in_progress` | yes      | `processed/total` | `processed / total` percent      | `processed/total`        |
| `completed`   | no       | —             | 100%                                 | `processed/total`        |

- A run is "running" while the status is `counting`, `started` or `in_progress`. Only a running run shows the header pill; the backfill page keeps the last snapshot after it completes.
- The percent is `processed / total` rounded, capped at 100. It is 0 while `total` is `null` or `0`.
- `total` is `null` only in the `counting` status. Do not treat it as `0`: `0` means the count finished and found no outdated users.
- The backfill page shows the panel while a snapshot exists and an empty state ("Jelenleg nincs folyamatban a felhasználói adatok visszatöltése.") otherwise.

## History chart

The backfill page also shows "Korábbi felhasználói visszatöltések", a Highcharts chart of past runs. It is not live: it loads `GET /api/outdated-users-snapshots/highcharts` once when the page opens (`HighchartsDataService.getOutdatedUsersSnapshotSeries()`), and the chart does not refresh while the page stays open.

- Series: `Total users` and `Processed users` on the left axis (counts), `Progress (%)` on a right axis fixed to 0–100, and `Run time (sec)` on a second right axis. Each series carries a `series` key (`UserBackfillSeries`: `TotalUsers`, `ProcessedUsers`, `ProgressPercent`, `RunTimeSec`); the chart keys its styling on that, and `name` is only the display label.
- Each point is one snapshot at its `createdAt`. `y` is `null` for `Total users` and `Progress (%)` while the run is counting, which leaves a gap. The tooltip shows the snapshot's status and `snapshotId`.
- While loading, nothing is shown. When there are no points, or the request fails (the error is toasted), it shows "Még nincs korábbi futás.".

## Source of truth

The producer-side schema is documented in the comment stream service. This file covers only how the UI consumes it.
