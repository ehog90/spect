# Backfill Run Tracking (spect-entities 6.0.0)

`@ehog90/spect-entities` 6.0.0 merged `BackfillProgress` and `OutdatedUsersSnapshot` into a single `UserBackfillRun` schema (collection `user_backfill_runs`). One document tracks one outdated users run.

## Schema

- `snapshotId` (unique): run identifier, used as the key for every update
- `jobId`: job identifier (not unique)
- `status`: `counting` → `in_progress` → `completed` | `failed` | `cancelled` (`pending` is also allowed by the schema)
- `totalUsers` (`null` while counting), `processedUsers`, `updatedUsers`, `failedUsers`: progress metrics
- `userIds[]`: the exact users of the run, kept so it can be resumed after a restart
- `createdAt`, `completedAt`, `checkHours`, `queryFilters`, `error`

The schema declares its own indices, so the data service does not create any.

## UserBackfillRunDataService

[user-backfill-run-data.service.ts](services/user-backfill-run-data/user-backfill-run-data.service.ts), registered and exported by [mongo.module.ts](mongo.module.ts).

- `createRun()`: create the run in `counting` status
- `markStarted()`: store `totalUsers` and `userIds`, set `in_progress`
- `updateProgress()`: store the processed, updated and failed counts
- `markCompleted()` / `markFailed()` / `markCancelled()`: finish the run
- `findBySnapshotId()`, `findByJobId()`, `findActiveRuns()`: lookups
- `deleteOldRuns()`: cleanup of finished runs
- `getStats()`: aggregation by status

## Usage

[user-manager.service.ts](../user-manager/services/user-manager/user-manager.service.ts) (`checkOutdatedUsers`) generates a `jobId` and a `snapshotId` with `nanoid` and:

1. creates the run before counting
2. stores the total and the user IDs once the outdated users are loaded
3. persists the counts every 100 processed users
4. marks the run completed, failed or cancelled

Open item: resuming unfinished runs on startup is not wired in.

## Migration

Existing documents are not migrated automatically. Rename `outdated_users_snapshots` and drop `backfill_progress`:

```js
db.outdated_users_snapshots.renameCollection('user_backfill_runs');
db.backfill_progress.drop();
```
