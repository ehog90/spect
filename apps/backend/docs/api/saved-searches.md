# Saved searches

`/api/saved-searches` stores comment searches (texts, users, forums and the AND/OR operator) so the frontend can run
them again with one click. Release: `2026-11-23-2`.

There are no user accounts, so saved searches are **shared by everyone** who uses the instance, like watched forums.
The result limit and the offset of a search are not saved.

Dates are ISO 8601 UTC strings.

## `SavedSearch`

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

## Endpoints

| Method and path | Body | Response |
| --- | --- | --- |
| `GET /api/saved-searches` | - | `200` `SavedSearch[]`, most recently used first, then the newest saved |
| `POST /api/saved-searches` | `{ "name": string, "query": SavedSearchQuery }` | `201` the created `SavedSearch`; `200` the existing one if an identical query is saved already (the name is **not** changed); `400` validation error; `422` the limit is reached |
| `DELETE /api/saved-searches/{id}` | - | `204`, also when it does not exist or the id is malformed |
| `POST /api/saved-searches/{id}/uses` | - | `204`; `404` if it does not exist |

`400` is a `ValidationProblemDetails` whose `errors` keys are `name`, `query`, `query.texts`, `query.userIds`,
`query.forumIds` and `query.op`. `422` is a `ProblemDetails`.

## Validation

- `name`: trimmed, 1-80 characters.
- `query.texts`: 0-20 items, each 1-500 characters and not blank. Newlines are allowed. They are not trimmed or reordered.
- `query.userIds`, `query.forumIds`: 0-50 items each, non-empty, duplicates removed (first occurrence kept).
- At least one of `texts` or `userIds` must be non-empty.
- `query.op`: `AND` or `OR` (exact case).
- At most 200 saved searches. The count check is not atomic with the insert. An identical search that is saved already
  is still answered with `200` at the limit.

## Duplicate detection

`queryHash` is the SHA-256 (lowercase hex) of the canonical JSON `{"f":[…],"op":"…","t":[…],"u":[…]}`, written without
whitespace and without escaping non-ASCII characters, where `t`, `u` and `f` are sorted ordinally, `op` is `"AND"` when
there are fewer than two texts, and the texts are used exactly as saved. A unique index on `queryHash` makes the check
race-free: on a duplicate key error the service loads the existing document and answers `200`.

## MongoDB setup (4.4)

The collection is `saved_searches`. The application does **not** create it or its indexes, so run this once with
`mongosh` **before** the first deploy of this release (it works against a 4.4 server; if the application writes first, the
collection exists without the validator and `createCollection` fails).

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

Stored document:

```jsonc
{
  "_id": ObjectId("6740f1c2a1b2c3d4e5f60718"),
  "name": "Regor kommentek",
  "texts": ["regor", "gyökér"],
  "userIds": ["12345678"],
  "forumIds": ["regor"],
  "op": "OR",
  "queryHash": "9f2c…",
  "createdAt": ISODate("2026-11-23T15:04:05Z"),
  "lastUsedAt": null,        // null until the first use
  "useCount": NumberInt(0)
}
```

All operations are single-document, so no transactions are needed.

## Adding accounts later

Add `ownerId` to the documents, make the unique index `{ ownerId: 1, queryHash: 1 }`, change the list index to
`{ ownerId: 1, lastUsedAt: -1, createdAt: -1 }`, and scope every operation by `ownerId`. The response does not expose
the owner, so clients do not change.
