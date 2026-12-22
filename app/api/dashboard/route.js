import { connect, usedNow } from "@/lib/db";
export const dynamic = "force-dynamic";

export async function GET(req) {
  const s = new URL(req.url).searchParams;
  const id = Number(s.get("id")), page = Math.max(1, parseInt(s.get("page")) || 1);
  const { db } = await connect();
  if (!id) return Response.json(await db.collection("providers").find().sort({ _id: 1 }).toArray());
  const p = await db.collection("providers").findOne({ _id: id });
  if (!p) return Response.json({ error: "Not found" }, { status: 404 });
  const filter = { providers: id };
  if (Number(s.get("service"))) filter.service = Number(s.get("service"));
  const q = (s.get("q") || "").slice(0, 50).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (q) filter.$or = ["name", "mobile", "city", "description"].map((k) => ({ [k]: { $regex: q, $options: "i" } }));
  const leads = db.collection("leads");
  const [total, matched, rows] = await Promise.all([
    leads.countDocuments({ providers: id }), leads.countDocuments(filter),
    leads.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 5).limit(5).toArray(),
  ]);
  return Response.json({ ...p, total, remaining: Math.max(0, p.quota - usedNow(p)), rows, pages: Math.max(1, Math.ceil(matched / 5)) });
}
