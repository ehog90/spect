---
name: sync-mongo-schema
description: Sync the document structure (fields and types) from the live disqus-finder-dotnet MongoDB down into this package's Mongoose schema files. Use when asked to sync, pull, or reconcile the Mongo schema/fields with the classes in src/mongo. For indexes, use sync-mongo-indexes instead.
---

# Sync the Mongo document schema into the classes

Infer the field structure of each `disqus-finder-dotnet` collection by sampling
documents, then make the Mongoose classes in `src/mongo/*.schema.ts` declare
those fields. The database is the source of truth; the schema classes are what
gets edited. For indexes, use the `sync-mongo-indexes` skill.

**MongoDB is schemaless.** The dump is an inference from a *sample*, so rare
fields and occasional type drift can be missed. Treat it as strong evidence,
not a spec, and never delete a declared field just because the sample didn't
contain it — flag it instead (see step 4).

## 1. Connection

Same `.env` as `sync-mongo-indexes` (gitignored; `.env.example` is the template).
No authentication.

- `MONGO_URI` — e.g. `mongodb://192.168.1.22:27019`
- `MONGO_DB` — e.g. `disqus-finder-dotnet`
- `SAMPLE_SIZE` — optional, docs sampled per collection (default 200)
- `COLLECTIONS` — optional comma-separated subset to sample (default: all).
  `$sample` over huge collections is slow, so target a subset when you can,
  e.g. `COLLECTIONS=robots,watched-forums`.

## 2. Dump the inferred schema

From the repo root:

```bash
node --env-file=.env .claude/skills/sync-mongo-schema/scripts/dump-schema.mjs
```

`$sample` over large collections (e.g. `comments-all`) can take a minute or
more — let it finish; it prints all output at the end. Output shape:

```jsonc
{
  "db": "...", "sampleSize": 200,
  "collections": {
    "<collection>": {
      "sampled": 200,
      "fields": {
        "comment.disqusId":   { "types": ["string"], "presentIn": 200, "optional": false },
        "comment.author.userId": { "types": ["string"], "presentIn": 188, "optional": true }
      }
    }
  }
}
```

- Field paths use dots for nested objects and a `[]` suffix for array elements
  (`bh[]`, `bh[].d`).
- `optional: true` means the field was absent from at least one sampled doc.

If the connection fails, report it and stop — don't edit schemas blind.

## 3. Map collections to schema files

Find each collection's file by its `@Schema({ collection: '...' })` value
(re-derive it from the files; don't trust a stale table). Same mapping the
`sync-mongo-indexes` skill lists. A live collection with no schema file is a
finding to report, not a file to invent.

## 4. Reconcile each class

Mirror the DB keys **exactly** — this DB uses short names (`cn`, `li`, `bm`,
`bh`, `abf`). Match the conventions already in `users.schema.ts`:

| inferred type                | `@Prop` declaration                                  |
| ---------------------------- | ---------------------------------------------------- |
| `string` / `number` / `boolean` | `@Prop() name: string` (etc.)                     |
| `date`                       | `@Prop() name: Date`                                 |
| `ObjectId`                   | `@Prop({ type: SchemaTypes.ObjectId }) name: Types.ObjectId` |
| `Decimal128`                 | `@Prop({ type: SchemaTypes.Decimal128 }) name: Types.Decimal128` |
| `object` with known fields   | a separate exported class + `@Prop() name: ThatClass` |
| `object` freeform / mixed types | `@Prop({ type: 'object' }) name: unknown`         |
| array of primitives (`kw[]`→string) | `@Prop() name: string[]`                      |
| array of objects (`bh[]`)    | nested class + `@Prop({ type: [ThatClass] }) name: ThatClass[]` |
| multiple non-null `types`    | `@Prop({ type: SchemaTypes.Mixed }) name: unknown` + flag it |

Optionality:

- `optional: true` → mark the TS field optional with `?` and no `required`.
- `optional: false` (present in every sampled doc) → non-optional field. Only
  add `@Prop({ required: true })` when the field is clearly always-present and
  load-bearing (as `updated` is on `User`); don't sprinkle `required` from
  sampling alone — note it and let the user decide.

Drift to report rather than act on silently:

- **Schema field not in the dump** — may be rare or newly removed. Flag it; ask
  before deleting.
- **DB field not in the schema** — add it (that's the point of the sync).
- **Type mismatch** (schema says `string`, dump says `number`/mixed) — flag with
  the sampled types; don't flip a type on thin evidence. Consider re-running with
  a larger `SAMPLE_SIZE` before deciding.

Keep edits minimal: don't reformat untouched code; leave `_id` alone.

## 5. Verify

```bash
npm run lint
npm run build
```

Then summarize per collection: fields added/changed, new nested classes, and
every drift/type-mismatch you flagged.
