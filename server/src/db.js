import { MongoClient, ObjectId } from 'mongodb';
import { ser, serAll } from './util.js';

let client;
let database;

export const newId = () => new ObjectId().toHexString();

export async function connectDb() {
  if (database) return database;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000, maxPoolSize: 10 });
  let lastErr;
  for (let i = 1; i <= 4; i++) {
    try {
      await client.connect();
      database = client.db(process.env.MONGODB_DB || 'langar');
      await database.command({ ping: 1 });
      return database;
    } catch (e) {
      lastErr = e;
      console.error(`MongoDB connection attempt ${i} failed: ${e.message}`);
      await new Promise((r) => setTimeout(r, 2000 * i));
    }
  }
  throw lastErr;
}

export const col = (name) => database.collection(name);
export const ping = () => database.command({ ping: 1 });
export async function closeDb() {
  if (client) await client.close();
  client = undefined;
  database = undefined;
}

// ---- tiny helpers: documents come back with `id` instead of `_id` ----
export const getOne = async (name, id, opts) => (id ? ser(await col(name).findOne({ _id: String(id) }, opts)) : null);
export const findOne = async (name, filter, opts) => ser(await col(name).findOne(filter, opts));
export const list = async (name, filter = {}, opts = {}) => serAll(await col(name).find(filter, opts).toArray());

// Runs fn(session) in a transaction (Atlas M0 is a replica set, so transactions work). Retries on write conflicts.
export async function withTx(fn) {
  const session = client.startSession();
  let result;
  try {
    await session.withTransaction(async () => { result = await fn(session); }, { readConcern: { level: 'majority' }, writeConcern: { w: 'majority' } });
    return result;
  } finally {
    await session.endSession();
  }
}

// Indexes keep every query fast and enforce uniqueness even when two requests race.
const COLLECTIONS = ['users', 'centers', 'departments', 'programmes', 'kadhavs', 'boilers', 'plots', 'bulkAssets', 'entries', 'containers', 'cookBatches', 'locks', 'counters'];
export async function ensureIndexes() {
  // collections are created up front (older MongoDB versions cannot create them inside a transaction)
  const have = new Set((await database.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  await Promise.all(COLLECTIONS.filter((n) => !have.has(n)).map((n) => database.createCollection(n).catch((e) => { if (e.codeName !== 'NamespaceExists') throw e; })));
  const ix = (name, spec, opts = {}) => col(name).createIndex(spec, opts);
  await Promise.all([
    ix('users', { badgeKey: 1 }, { unique: true }),
    ix('users', { emailKey: 1 }, { unique: true, partialFilterExpression: { emailKey: { $gt: '' } } }),
    ix('users', { centerId: 1, role: 1 }),
    ix('programmes', { centerId: 1, isCurrent: 1 }),
    ix('programmes', { centerId: 1, name: 1 }, { unique: true }),
    ix('kadhavs', { centerId: 1, kadhavNo: 1 }, { unique: true }),
    ix('boilers', { centerId: 1, boilerNo: 1 }, { unique: true }),
    ix('plots', { centerId: 1, plotNo: 1 }, { unique: true }),
    ix('entries', { centerId: 1, programmeId: 1, createdAt: -1 }),
    ix('entries', { centerId: 1, programmeId: 1, type: 1 }),
    ix('containers', { centerId: 1, status: 1, kind: 1 }),
    ix('containers', { centerId: 1, entryId: 1 }),
    ix('containers', { centerId: 1, programmeId: 1 }),
    ix('cookBatches', { centerId: 1, status: 1 }),
    ix('cookBatches', { centerId: 1, sourceId: 1 }),
    ix('cookBatches', { centerId: 1, programmeId: 1 }),
    ix('locks', { batchId: 1 }),
  ]);
}
