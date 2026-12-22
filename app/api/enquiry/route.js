import { validate, createLead } from "@/lib/leads";
import { isAdmin } from "@/lib/db";

export async function POST(req) {
  const body = await req.json().catch(() => null);
  const { data, error } = validate(body);
  if (error) return Response.json({ error }, { status: 400 });
  try {
    const r = await createLead(data, { failEmail: isAdmin(req) && body.failEmail === true });
    return Response.json(r, { status: 201 });
  } catch (e) {
    if (e.code === 11000) return Response.json({ error: "This mobile number already has an enquiry for this service." }, { status: 409 });
    console.error(e);
    return Response.json({ error: "Could not save your enquiry. Please try again." }, { status: 500 });
  }
}
