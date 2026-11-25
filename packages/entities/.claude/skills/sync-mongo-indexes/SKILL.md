---
name: sync-mongo-indexes
description: Sync the MongoDB indexes from the live disqus-finder-dotnet database down into this package's Mongoose schema files. Use when asked to sync, pull, or reconcile Mongo indexes with the schemas in src/mongo.
---

# Sync Mongo indexes into the schemas

Read the live indexes from the `disqus-finder-dotnet` MongoDB and make the
Mongoose schema files in `src/mongo/*.schema.ts` declare exactly those indexes.
The database is the source of truth; the schema files are what gets edited.

## 1. Connection

Connection config lives in `.env` (gitignored; `.env.example` is the committed
template). The DB has **no authentication**.

- `MONGO_URI` — e.g. `mongodb://192.168.1.22:27019`
- `MONGO_DB` — e.g. `disqus-finder-dotnet`

If `.env` is missing, copy it from `.env.example` and tell the user before
connecting. Never hardcode the host/db in code or commit `.env`.

## 2. Dump the live indexes

From the repo root:

```bash
node --env-file=.env .claude/skills/sync-mongo-indexes/scripts/dump-indexes.mjs
```

It prints JSON: `{ db, collections: { <collectionName>: [ <index>, ... ] } }`.
The implicit `_id_` index is already filtered out. If the connection fails
(host unreachable / VPN), report that and stop — do not edit schemas blind.

## 3. Map collections to schema files

Each index belongs to a collection; find the schema file by its
`@Schema({ collection: '...' })`. Current mapping:

| collection           | file                                  | schema export            |
| -------------------- | ------------------------------------- | ------------------------ |
| `comments-all`       | `src/mongo/comment.schema.ts`         | `CommentSchema`          |
| `robots`             | `src/mongo/robot.schema.ts`           | `RobotSchema`            |
| `threads`            | `src/mongo/thread.schema.ts`          | `ThreadSchema`           |
| `threads-ttl`        | `src/mongo/thread.schema.ts`          | `ThreadTtlSchema`        |
| `user_backfill_runs` | `src/mongo/user-backfill-run.schema.ts` | `UserBackfillRunSchema` |
| `users`              | `src/mongo/users.schema.ts`           | `UserSchema`             |
| `watched-forums`     | `src/mongo/watched-forum.schema.ts`   | `WatchedForumSchema`     |

Don't trust this table blindly — re-derive it from the `collection:` values in
the schema files, since files get added/renamed. A live collection with no
matching schema file is a finding to report, not something to invent a file for.

## 4. Reconcile each schema

For every index in the dump, make the schema declare it, matching the
project's existing conventions (see `user-backfill-run.schema.ts` for examples):

- **Single-field index, default options** → set `index: true` in that field's
  `@Prop({ ... })`.
- **Single-field with options** (`unique`, `sparse`, `expireAfterSeconds`,
  `partialFilterExpression`) or **any compound index** (more than one key) →
  add a `<Schema>.index({ ...keys }, { ...options })` call after the
  `SchemaFactory.createForClass` line. Preserve the exact key order and
  direction (`1` / `-1`) and sort/options from the dump.
- A `2dsphere`/text/other special key type → keep the type string, e.g.
  `.index({ location: '2dsphere' })`.

Then handle drift in the other direction: if a schema declares an index that is
**not** in the live dump, call it out and ask whether to remove it (the DB is
the source of truth, but a pending/unpushed schema index may be intentional —
don't delete silently).

Keep edits minimal: don't reformat untouched code, and leave the implicit `_id`
index alone.

## 5. Verify

```bash
npm run lint
npm run build
```

Then summarize, per collection: indexes added/changed in the schema, and any
drift you flagged (live-only collections, or schema-only indexes).
