// Samples documents from every real collection in the target MongoDB database
// and infers the field structure (path -> BSON type(s) + how often present), as
// JSON on stdout, so the sync-mongo-schema skill can reconcile the inferred
// shape against the @Prop fields in src/mongo/*.schema.ts.
//
// MongoDB is schemaless, so this is an inference from a SAMPLE, not ground truth:
// rare fields or type drift may be missed. Treat the output as evidence, not a
// spec. Raise SAMPLE_SIZE for more confidence on large collections.
//
// Usage (from the repo root):
//   node --env-file=.env .claude/skills/sync-mongo-schema/scripts/dump-schema.mjs
//
// Env (see .env.example):
//   MONGO_URI    e.g. mongodb://192.168.1.22:27019   (no auth)
//   MONGO_DB     e.g. disqus-finder-dotnet
//   SAMPLE_SIZE  documents to sample per collection (default 200)
//   COLLECTIONS  optional comma-separated list to limit which collections are
//                sampled (default: all). $sample over huge collections is slow,
//                so target a subset when you only need a few.
import { MongoClient } from 'mongodb';

const uri = process.env.MONGO_URI;
const dbName = process.env.MONGO_DB;
const sampleSize = Number(process.env.SAMPLE_SIZE ?? 200);
const only = (process.env.COLLECTIONS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (!uri || !dbName) {
  console.error(
    'Missing MONGO_URI or MONGO_DB. Copy .env.example to .env, then run with: node --env-file=.env ...',
  );
  process.exit(1);
}

const MAX_DEPTH = 6;

// Classify a value into a stable type name. BSON types expose `_bsontype`.
function typeOf(v) {
  if (v === null || v === undefined) return 'null';
  if (Array.isArray(v)) return 'array';
  if (v instanceof Date) return 'date';
  if (typeof v === 'object' && v._bsontype) return v._bsontype; // ObjectId, Decimal128, Long, Binary, ...
  if (typeof v === 'object') return 'object';
  return typeof v; // string | number | boolean
}

// Walk a document, recording each field path into `fields`.
function walk(obj, fields, prefix, depth) {
  if (depth > MAX_DEPTH) return;
  for (const [key, value] of Object.entries(obj)) {
    // The implicit _id is auto-managed by Mongoose and never declared.
    if (!prefix && key === '_id') continue;
    const path = prefix ? `${prefix}.${key}` : key;
    const entry = (fields[path] ??= { types: new Set(), present: 0 });
    entry.present += 1;
    const t = typeOf(value);
    entry.types.add(t);

    if (t === 'object') {
      walk(value, fields, path, depth + 1);
    } else if (t === 'array' && value.length) {
      // Record element types under `path[]`; recurse into object elements.
      const elemPath = `${path}[]`;
      const elem = (fields[elemPath] ??= { types: new Set(), present: 0 });
      for (const item of value) {
        elem.present += 1;
        const et = typeOf(item);
        elem.types.add(et);
        if (et === 'object') walk(item, fields, elemPath, depth + 1);
      }
    }
  }
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });

try {
  await client.connect();
  const db = client.db(dbName);
  const collections = (await db.listCollections().toArray())
    .filter((c) => c.type === 'collection')
    .filter((c) => only.length === 0 || only.includes(c.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  const result = {};
  for (const { name } of collections) {
    const docs = await db
      .collection(name)
      .aggregate([{ $sample: { size: sampleSize } }])
      .toArray();

    const fields = {};
    for (const doc of docs) walk(doc, fields, '', 0);

    result[name] = {
      sampled: docs.length,
      fields: Object.fromEntries(
        Object.entries(fields)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([path, { types, present }]) => [
            path,
            {
              types: [...types].sort(),
              presentIn: present,
              optional: present < docs.length, // not seen in every sampled doc
            },
          ]),
      ),
    };
  }

  console.log(
    JSON.stringify({ db: dbName, sampleSize, collections: result }, null, 2),
  );
} catch (err) {
  console.error(`Failed to sample ${uri}/${dbName}:`, err.message);
  process.exit(1);
} finally {
  await client.close();
}
