// Dumps the live indexes of every collection in the target MongoDB database as
// JSON on stdout, so the sync-mongo-indexes skill can reconcile them against the
// Mongoose schema files in src/mongo.
//
// Usage (from the repo root):
//   node --env-file=.env .claude/skills/sync-mongo-indexes/scripts/dump-indexes.mjs
//
// Env (see .env.example):
//   MONGO_URI  e.g. mongodb://192.168.1.22:27019   (no auth)
//   MONGO_DB   e.g. disqus-finder-dotnet
import { MongoClient } from 'mongodb';

const uri = process.env.MONGO_URI;
const dbName = process.env.MONGO_DB;

if (!uri || !dbName) {
  console.error(
    'Missing MONGO_URI or MONGO_DB. Copy .env.example to .env, then run with: node --env-file=.env ...',
  );
  process.exit(1);
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });

try {
  await client.connect();
  const db = client.db(dbName);
  // Only real collections have indexes; views do not, so filter them out.
  const collections = (await db.listCollections().toArray())
    .filter((c) => c.type === 'collection')
    .sort((a, b) => a.name.localeCompare(b.name));

  const result = {};
  for (const { name } of collections) {
    const indexes = await db.collection(name).indexes();
    // Drop the implicit _id_ index; it is never declared in the schemas.
    result[name] = indexes.filter((ix) => ix.name !== '_id_');
  }

  console.log(JSON.stringify({ db: dbName, collections: result }, null, 2));
} catch (err) {
  console.error(`Failed to read indexes from ${uri}/${dbName}:`, err.message);
  process.exit(1);
} finally {
  await client.close();
}
