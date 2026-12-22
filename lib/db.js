import { MongoClient } from "mongodb";

async function init() {
  const client = await new MongoClient(process.env.MONGODB_URI).connect();
  const db = client.db();
  await Promise.all([
    db.collection("leads").createIndex({ mobile: 1, service: 1 }, { unique: true }),
    db.collection("leads").createIndex({ providers: 1, createdAt: -1 }),
    db.collection("assignments").createIndex({ leadId: 1, providerId: 1 }, { unique: true }),
    db.collection("payments").createIndex({ paymentId: 1 }, { unique: true }),
    db.collection("events").createIndex({ eventId: 1 }, { unique: true }),
  ]);
  // Idempotent seed: $setOnInsert never overwrites live data.
  await db.collection("providers").bulkWrite([1,2,3,4,5,6,7,8].map((n) => ({ updateOne: {
    filter: { _id: n }, upsert: true,
    update: { $setOnInsert: { name: `Provider ${n}`, services: [n <= 4 ? 1 : 2, 3], quota: 10, used: 0, month: "", active: true, subscribed: false } },
  }})));
  await db.collection("state").updateOne({ _id: "allocator" }, { $setOnInsert: { seq: 0, cursor: {} } }, { upsert: true });
  return { client, db };
}

export function connect() {
  globalThis._db ??= init().catch((e) => { globalThis._db = null; throw e; });
  return globalThis._db;
}

export async function tx(fn) {
  const { client, db } = await connect();
  const session = client.startSession();
  try {
    return await session.withTransaction(() => fn(db, session), { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
  } finally { await session.endSession(); }
}

export const monthKey = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
export const usedNow = (p) => (p.month === monthKey() ? p.used : 0);
export const isAdmin = (req) => !!process.env.ADMIN_KEY && req.headers.get("x-admin-key") === process.env.ADMIN_KEY;
