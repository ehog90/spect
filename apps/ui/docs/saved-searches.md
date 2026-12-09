# Saved searches

Users can save a comment search (texts, users, forums and the AND/OR operator) and run it again with one click from the **Mentett keresések** page (`/saved-searches`).

Backend release: to be assigned (`SpectBackend`). The frontend is implemented against the contract below.

The app has no user accounts, so saved searches are **shared by everyone** who uses the instance, the same way watched forums are.

## What is saved

| Saved | Not saved |
| --- | --- |
| `texts`, `userIds`, `forumIds`, `op` | The page size (`l`) and the offset (`o`) |

The search page loads results in pages as you scroll and always uses its own page size (`COMMENT_SEARCH_PAGE_SIZE`), overriding the `l` of a URL. Saving it would only mislead.

Running a saved search is a plain navigation to `/comment-search?s={base64}`, the same URL the search page builds itself (`CommentSearchContext.toBase64()`), so the search page needs no special case and the link can be opened in a new tab.

## Pages and components

| Piece | Location |
| --- | --- |
| Saved searches page | `components/search/saved-searches/` (`regor-saved-searches`) |
| Save dialog | `components/search/save-search-dialog/` (`regor-save-search-dialog`), opened by the **Mentés** button next to **Keresés** |
| Query summary (texts, user badges, forum badges) | `components/search/saved-search-summary/` (`regor-saved-search-summary`), used by the cards and the dialog |
| HTTP client | `services/data/saved-search-data.service.ts` |
| Types | `SavedSearch`, `SavedSearchQuery`, `SavedSearchDraft` in `types/search.type.ts` |

Behaviour:

- The whole card is the link (`a.ss-link::after` covers it); the delete button sits above it. Deleting asks for confirmation.
- Opening a card calls `POST /api/saved-searches/{id}/uses` (fire and forget) so the list stays ordered by recent use. The list is not re-sorted while it is on screen.
- Saving an identical search again does not create a duplicate: the server answers `200` with the existing one and the UI says so.
- Layout shifts: loading shows skeleton cards with the card's minimum height; the card shows at most 2 texts and 3 users/forums as single-line rows with a fixed row height (the rest is a `+N` pill), so user badges loading in do not move anything.

## API

All endpoints are under `/api/saved-searches`. Dates are ISO 8601 UTC strings.

### `SavedSearch`

```json
{
  "id": "6740f1c2a1b2c3d4e5f60718",
  "name": "Regor kommentek",
  "query": {
    "texts": ["regor", "gyökér"],
    "userIds": ["12345678"],
    "forumIds": ["regor"],
    "op": "OR"
  },
  "createdAt": "2026-11-23T15:04:05.000Z",
  "lastUsedAt": null,
  "useCount": 0
}
```

### Endpoints

| Method and path | Body | Response |
| --- | --- | --- |
| `GET /api/saved-searches` | - | `200` `SavedSearch[]`, most recently used first, then the newest saved |
| `POST /api/saved-searches` | `{ "name": string, "query": SavedSearchQuery }` | `201` the created `SavedSearch`; `200` the existing one if an identical query is saved already (the name is **not** changed); `400` validation error; `422` the limit is reached |
| `DELETE /api/saved-searches/{id}` | - | `204`, also when it does not exist (idempotent, so a stale list does not produce an error) |
| `POST /api/saved-searches/{id}/uses` | - | `204`; `404` if it does not exist |

### Validation (server side)

- `name`: trimmed, 1-80 characters.
- `query.texts`: 0-20 items, each 1-500 characters and not blank. Newlines are allowed (the "ÉSZ" helper saves `"É\nS\nZ"`). Do not trim or reorder them in storage.
- `query.userIds`, `query.forumIds`: 0-50 items each, non-empty, duplicates removed.
- At least one of `texts` or `userIds` must be non-empty (this is what `CommentSearchContext.validForSearch` requires).
- `query.op`: `AND` or `OR`.
- At most 200 saved searches. The count check is not atomic with the insert; that is acceptable for this limit.

## MongoDB storage (4.4)

Collection: `saved_searches`.

```jsonc
{
  "_id": ObjectId("6740f1c2a1b2c3d4e5f60718"),
  "name": "Regor kommentek",
  "texts": ["regor", "gyökér"],
  "userIds": ["12345678"],
  "forumIds": ["regor"],
  "op": "OR",
  "queryHash": "9f2c…",       // SHA-256 hex of the canonical query, see below
  "createdAt": ISODate("2026-11-23T15:04:05Z"),
  "lastUsedAt": null,           // null until the first use
  "useCount": NumberInt(0)
}
```

The query is stored flat, with the same field names the search stream endpoint takes (`texts`, `userIds`, `forumIds`), so a saved search maps directly onto `GET /api/comments/search-v2-sse/{op}` and onto the API contract above.

### Duplicate detection

`queryHash` is the SHA-256 (hex) of the canonical JSON `{"f":[…],"op":"…","t":[…],"u":[…]}` where:

- `t`, `u` and `f` are sorted ordinally (the order of the terms does not change the result),
- `op` is `"AND"` when there are fewer than two texts (the operator is meaningless then),
- the texts are used exactly as saved.

A unique index on `queryHash` makes the check race-free: on a duplicate key error (`11000`) the service loads the existing document by `queryHash` and answers `200`.

### Setup script

Run once with `mongosh` (it works against a 4.4 server). `$jsonSchema` validation and every operator used here exist in 4.4; nothing from 5.0+ (`$setWindowFields`, `$getField`, time series, resharding) is needed.

```js
db.createCollection('saved_searches', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['name', 'texts', 'userIds', 'forumIds', 'op', 'queryHash', 'createdAt', 'lastUsedAt', 'useCount'],
      additionalProperties: false,
      properties: {
        _id: { bsonType: 'objectId' },
        name: { bsonType: 'string', minLength: 1, maxLength: 80 },
        texts: { bsonType: 'array', maxItems: 20, items: { bsonType: 'string', minLength: 1, maxLength: 500 } },
        userIds: { bsonType: 'array', maxItems: 50, items: { bsonType: 'string', minLength: 1 } },
        forumIds: { bsonType: 'array', maxItems: 50, items: { bsonType: 'string', minLength: 1 } },
        op: { enum: ['AND', 'OR'] },
        queryHash: { bsonType: 'string', pattern: '^[0-9a-f]{64}$' },
        createdAt: { bsonType: 'date' },
        lastUsedAt: { bsonType: ['date', 'null'] },
        useCount: { bsonType: ['int', 'long'], minimum: 0 },
      },
    },
  },
  validationLevel: 'strict',
  validationAction: 'error',
});

// Duplicate detection.
db.saved_searches.createIndex({ queryHash: 1 }, { name: 'ux_query_hash', unique: true });

// Serves the list order (`lastUsedAt` desc puts nulls last, then newest first) without an in-memory sort.
db.saved_searches.createIndex({ lastUsedAt: -1, createdAt: -1 }, { name: 'ix_last_used_created' });
```

### Operations

```js
// List
db.saved_searches.find().sort({ lastUsedAt: -1, createdAt: -1 }).limit(200);

// Create (duplicate key on ux_query_hash -> load the existing one)
db.saved_searches.insertOne({ name, texts, userIds, forumIds, op, queryHash, createdAt: new Date(), lastUsedAt: null, useCount: NumberInt(0) });

// Use
db.saved_searches.updateOne({ _id }, { $set: { lastUsedAt: new Date() }, $inc: { useCount: 1 } });

// Delete
db.saved_searches.deleteOne({ _id });
```

All of these are single-document operations, so no transactions are needed.

### Capacity

At most 200 small documents (a few hundred bytes to a few kilobytes), so the collection is tiny and both indexes stay in memory.

### Adding accounts later

Add `ownerId` to the documents, make the unique index `{ ownerId: 1, queryHash: 1 }`, change the list index to `{ ownerId: 1, lastUsedAt: -1, createdAt: -1 }`, and scope every operation above by `ownerId`. The frontend does not need to change, because it never sends or sees the owner.
