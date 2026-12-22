import { ObjectId } from "mongodb";
import { connect, tx, monthKey, usedNow } from "./db";

const RULES = { 1: { must: [1], pool: [2,3,4] }, 2: { must: [5], pool: [6,7,8] }, 3: { must: [1,4], pool: [2,3,5,6,7,8] } };

export function validate(b) {
  const d = {
    name: String(b?.name ?? "").trim(), mobile: String(b?.mobile ?? "").trim(),
    city: String(b?.city ?? "").trim(), service: Number(b?.service), description: String(b?.description ?? "").trim(),
  };
  if (d.name.length < 2 || d.name.length > 80) return { error: "Enter a name (2–80 characters)." };
  if (!/^[6-9]\d{9}$/.test(d.mobile)) return { error: "Enter a valid 10-digit mobile number." };
  if (d.city.length < 2 || d.city.length > 60) return { error: "Enter a city." };
  if (!RULES[d.service]) return { error: "Choose a service." };
  if (d.description.length < 5 || d.description.length > 1000) return { error: "Describe the requirement (5–1000 characters)." };
  return { data: d };
}

// Must run inside a transaction. The first write bumps one shared document, so concurrent
// allocations conflict and retry one after another: no stale quota or rotation reads.
async function allocate(db, session, lead) {
  const state = await db.collection("state").findOneAndUpdate({ _id: "allocator" }, { $inc: { seq: 1 } }, { session, returnDocument: "after" });
  const all = await db.collection("providers").find({}, { session }).toArray();
  const byId = new Map(all.map((p) => [p._id, p]));
  const ok = (id) => byId.get(id).active && usedNow(byId.get(id)) < byId.get(id).quota;
  const { must, pool } = RULES[lead.service];

  const blocked = must.filter((id) => !ok(id)).map((id) => `Provider ${id} ${byId.get(id).active ? "quota exhausted" : "inactive"}`);
  // Round robin: start just after the provider picked last time for this service.
  const at = pool.indexOf(state.cursor[lead.service]) + 1;
  const picks = [...pool.slice(at), ...pool.slice(0, at)].filter(ok).slice(0, 3 - must.length);
  if (picks.length < 3 - must.length) blocked.push("Not enough eligible providers in rotation pool");

  if (blocked.length) {
    await db.collection("leads").updateOne({ _id: lead._id }, { $set: { status: "pending", reason: blocked.join("; ") } }, { session });
    return { status: "pending", reason: blocked.join("; "), providers: [] };
  }
  const providers = [...must, ...picks];
  const month = monthKey();
  for (const id of providers)
    await db.collection("providers").updateOne({ _id: id }, { $set: { month, used: usedNow(byId.get(id)) + 1 } }, { session });
  await db.collection("state").updateOne({ _id: "allocator" }, { $set: { [`cursor.${lead.service}`]: picks.at(-1) } }, { session });
  await db.collection("assignments").insertMany(providers.map((providerId) => ({ leadId: lead._id, providerId, notify: "failed", attempts: 0, error: "Not sent yet" })), { session });
  await db.collection("leads").updateOne({ _id: lead._id }, { $set: { status: "assigned", reason: null, providers } }, { session });
  return { status: "assigned", providers };
}

export async function createLead(data, { failEmail = false } = {}) {
  const leadId = new ObjectId();
  const result = await tx(async (db, session) => {
    const lead = { _id: leadId, ...data, status: "pending", providers: [], createdAt: new Date() };
    await db.collection("leads").insertOne(lead, { session });
    return allocate(db, session, lead);
  });
  // The lead is already committed; a notification failure can never lose it.
  await notify({ leadId }, failEmail).catch(console.error);
  return { leadId: String(leadId), ...result };
}

export async function retryPending() {
  const { db } = await connect();
  const pending = await db.collection("leads").find({ status: "pending" }).sort({ createdAt: 1 }).limit(50).toArray();
  let assigned = 0;
  for (const p of pending) {
    const r = await tx(async (db, session) => {
      const lead = await db.collection("leads").findOne({ _id: p._id, status: "pending" }, { session });
      return lead && allocate(db, session, lead);
    });
    if (r?.status === "assigned") { assigned++; await notify({ leadId: p._id }).catch(console.error); }
  }
  return { checked: pending.length, assigned };
}

// Simulated email. Each row is claimed atomically, so parallel retries never double send.
export async function notify(filter = {}, fail = false) {
  const { db } = await connect();
  const col = db.collection("assignments");
  const rows = await col.find({ ...filter, notify: { $ne: "sent" } }).limit(100).toArray();
  let sent = 0, failed = 0;
  for (const r of rows) {
    const stale = new Date(Date.now() - 60000);
    const claim = await col.findOneAndUpdate(
      { _id: r._id, $or: [{ notify: "failed" }, { notify: "sending", claimedAt: { $lt: stale } }] },
      { $set: { notify: "sending", claimedAt: new Date() }, $inc: { attempts: 1 } });
    if (!claim) continue;
    // Replace this branch with a real email provider call.
    if (fail) failed++; else sent++;
    await col.updateOne({ _id: r._id }, { $set: fail ? { notify: "failed", error: "Simulated SMTP failure" } : { notify: "sent", error: null } });
  }
  return { sent, failed };
}
