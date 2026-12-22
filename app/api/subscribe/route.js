import { randomUUID } from "crypto";
import { connect } from "@/lib/db";

export async function POST(req) {
  const b = await req.json().catch(() => null);
  const { db } = await connect();
  const providerId = Number(b?.providerId);
  if (!(await db.collection("providers").findOne({ _id: providerId }))) return Response.json({ error: "Unknown provider" }, { status: 400 });
  const paymentId = `pay_${randomUUID()}`;
  await db.collection("payments").insertOne({ paymentId, providerId, status: "pending", createdAt: new Date() });
  return Response.json({ paymentId, status: "pending" }, { status: 201 });
}
