import { handleWebhook } from "@/lib/pay";

export async function POST(req) {
  const [status, body] = await handleWebhook(await req.text(), req.headers.get("x-signature"));
  return Response.json(body, { status });
}
