# Changelog

## 7.1.0

### Features

- `CommentSchema` lists the three partial indexes of the comments with a geocoded place (created by the API; the
  Nest services do not auto-create indexes).

## 7.0.0

### Breaking changes

- `WatchedForum.geolocatable` is replaced by `WatchedForum.aiPipeline` (`AiPipelineFlags`): one flag per step of
  `spect-ai-pipeline`, for now `geolocation`. Migrate the stored forums with the command in the backend CHANGELOG
  (2026-12-31-1).

### Features

- `AI_PIPELINE_STEPS` and `AiPipelineStepName`: the names of the pipeline steps.

## 6.9.0

### Features

- `WatchedForum.geolocatable`: the localizer (now `spect-ai-pipeline`) looks for places in the forum's comments.
- `Comment.geo`: the places found in the comment and what the geocoder answered for them, with the new
  `CommentGeoEntity`, `CommentPlaceEntity` and `GeocodedPlaceEntity` classes.

## 6.8.0

### Changes

- `Thread.q` (title and slug, the indexed text of thread search) replaces `Thread.sk`, and `{ t: -1, q: 1 }` replaces the `sk` index.

## 6.7.0

### Features

- `Comment` describes the whole document: `forum`, `p` (parent), `comment.message`, `comment.author`, `thread`,
  `nsMedia`, `images` and `votes`, with the new `CommentAuthorEntity`, `CommentMessageEntity`,
  `CommentThreadEntity`, `LegacyMediaEntity`, `SavedMediaEntity` and `CommentVotesEntity` classes.
- New `Regoring` schema (`regorings` collection, the same documents as `comments-all`).
- New `TimestampedVote` schema (`votesWithTime`), with `TimestampedVoteKey` as its `_id`.
- New `ChatConversation` (`chat-conversations`) and `ChatConversationTurn` (`chat-conversation-turns`) schemas.
- `Thread.sk` (title search trigrams) and `WatchedForum.visualData` are declared.
- `User.abf` and `User.hs` are typed (`UserActivityByForum`, `UserHourlyStatistics`).

## 6.1.0

### Features

- New `Robot` schema for the `robots` collection, with a unique `apiKey` field and optional `at`, `notes` and `secret` fields.
- New exports: `Robot`, `RobotDocument`, `RobotSchema`.

## 6.0.0

### Breaking changes

- Merged the `BackfillProgress` (`backfill_progress`) and `OutdatedUsersSnapshot`
  (`outdated_users_snapshots`) schemas into a single `UserBackfillRun` schema. The
  `OutdatedUsersSnapshot` schema is the base; the old schemas and their exports
  (`BackfillProgress`, `BackfillProgressDocument`, `BackfillProgressSchema`,
  `OutdatedUsersSnapshot`, `OutdatedUsersSnapshotDocument`, `OutdatedUsersSnapshotSchema`) are removed.
- New exports: `UserBackfillRun`, `UserBackfillRunDocument`, `UserBackfillRunSchema`.
- The collection is now `user_backfill_runs`. Existing documents are not migrated automatically;
  data in `outdated_users_snapshots` must be renamed (`db.outdated_users_snapshots.renameCollection('user_backfill_runs')`)
  and `backfill_progress` can be dropped.
- Field changes relative to `OutdatedUsersSnapshot`:
  - `status` now accepts `'pending' | 'counting' | 'in_progress' | 'completed' | 'failed' | 'cancelled'`
    (`'started'` from `BackfillProgress` is not carried over; use `'in_progress'`).
  - `totalUsers` is now nullable (`null` while counting, previously `BackfillProgress.total`).
  - Added `updatedUsers` and `failedUsers` (previously `BackfillProgress.updated` / `failed`).
- Field changes relative to `BackfillProgress`: `startedAt` is replaced by `createdAt`, `total` by
  `totalUsers`, `processed` by `processedUsers`, `updated` by `updatedUsers` and `failed` by `failedUsers`.
  `snapshotId` is now required and unique, and `jobId` is no longer unique.
