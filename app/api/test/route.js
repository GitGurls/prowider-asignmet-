import { randomUUID } from "crypto";
import { connect, isAdmin } from "@/lib/db";
import { retryPending, notify } from "@/lib/leads";
import { sign, handleWebhook } from "@/lib/pay";
export const maxDuration = 60;

export async function POST(req) {
  if (!isAdmin(req)) return Response.json({ error: "Wrong admin key" }, { status: 401 });
  const { action, providerId } = await req.json();
  const { db } = await connect();
  const id = Number(providerId);
  let out;
  if (action === "status") out = {
    providers: (await db.collection("providers").find().sort({ _id: 1 }).toArray()).map((p) => ({ id: p._id, used: p.used, month: p.month, quota: p.quota, active: p.active, subscribed: p.subscribed })),
    pendingLeads: await db.collection("leads").find({ status: "pending" }).limit(50).toArray(),
    failedNotifications: await db.collection("assignments").countDocuments({ notify: { $ne: "sent" } }),
    paymentEvents: await db.collection("events").find().sort({ at: -1 }).limit(10).toArray(),
  };
  else if (action === "retryLeads") out = await retryPending();
  else if (action === "retryEmails") out = await notify();
  else if (action === "toggle") out = await db.collection("providers").findOneAndUpdate({ _id: id }, [{ $set: { active: { $not: "$active" } } }], { returnDocument: "after" });
  else if (["success", "failed", "duplicate", "badSignature"].includes(action)) {
    if (!(await db.collection("providers").findOne({ _id: id }))) return Response.json({ error: "Choose a provider" }, { status: 400 });
    const paymentId = `pay_${randomUUID()}`;
    await db.collection("payments").insertOne({ paymentId, providerId: id, status: "pending", createdAt: new Date() });
    const raw = JSON.stringify({ eventId: `evt_${randomUUID()}`, paymentId, status: action === "failed" ? "failed" : "success" });
    const signature = action === "badSignature" ? "bad" : sign(raw);
    const calls = action === "duplicate" ? 3 : 1;
    out = await Promise.all(Array.from({ length: calls }, () => handleWebhook(raw, signature)));
  } else return Response.json({ error: "Unknown action" }, { status: 400 });
  return Response.json(out);
}
