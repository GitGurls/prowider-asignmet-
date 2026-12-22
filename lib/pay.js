import crypto from "crypto";
import { tx, monthKey } from "./db";

export const sign = (raw) => crypto.createHmac("sha256", process.env.WEBHOOK_SECRET).update(raw).digest("hex");

export async function handleWebhook(raw, signature) {
  if (!process.env.WEBHOOK_SECRET) return [500, { error: "Webhook secret not configured" }];
  const a = Buffer.from(sign(raw)), b = Buffer.from(signature || "");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return [401, { error: "Invalid signature" }];
  let e;
  try { e = JSON.parse(raw); } catch { return [400, { error: "Invalid JSON" }]; }
  if (typeof e?.eventId !== "string" || typeof e?.paymentId !== "string" || !["success", "failed"].includes(e?.status))
    return [400, { error: "Invalid event" }];
  try {
    return await tx(async (db, session) => {
      const payment = await db.collection("payments").findOne({ paymentId: e.paymentId }, { session });
      if (!payment) return [404, { error: "Unknown payment" }];
      const applied = payment.status === "pending";
      await db.collection("events").insertOne({ eventId: e.eventId, paymentId: e.paymentId, status: e.status, applied, at: new Date() }, { session });
      if (!applied) return [200, { ignored: true, reason: `Payment already ${payment.status}` }];
      await db.collection("payments").updateOne({ paymentId: e.paymentId }, { $set: { status: e.status, updatedAt: new Date() } }, { session });
      if (e.status === "success")
        await db.collection("providers").updateOne({ _id: payment.providerId }, { $set: { subscribed: true, used: 0, quota: 10, month: monthKey() } }, { session });
      return [200, { processed: true, status: e.status }];
    });
  } catch (err) {
    if (err.code === 11000) return [200, { duplicate: true }];
    throw err;
  }
}
