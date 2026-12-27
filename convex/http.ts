import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { verify } from "./lib/signature";

const http = httpRouter();

// Returns the raw body only when n8n signed it. A missing secret refuses everything.
async function readSigned(request: Request): Promise<string | null> {
  const secret = process.env.N8N_TO_CONVEX_SECRET;
  const body = await request.text();
  if (!secret) return null;
  const valid = await verify(secret, request.headers.get("x-lendloop-timestamp"), request.headers.get("x-lendloop-signature"), body);
  return valid ? body : null;
}

http.route({
  path: "/n8n/overdue",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    if ((await readSigned(request)) === null) return Response.json({ error: "Invalid signature" }, { status: 401 });
    return Response.json({ loans: await ctx.runQuery(internal.deliveries.overdue, {}) });
  }),
});

http.route({
  path: "/n8n/reminders",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await readSigned(request);
    if (body === null) return Response.json({ error: "Invalid signature" }, { status: 401 });
    let input: { loanId?: unknown; date?: unknown; status?: unknown } | null;
    try {
      input = JSON.parse(body);
    } catch {
      input = null;
    }
    const { loanId, date, status } = input ?? {};
    if (typeof loanId !== "string" || typeof date !== "string" || (status !== "sent" && status !== "failed")) {
      return Response.json({ error: "Invalid body" }, { status: 400 });
    }
    const recorded = await ctx.runMutation(internal.deliveries.recordReminder, { loanId, date, status });
    return recorded ? Response.json({ ok: true }) : Response.json({ error: "Unknown loan or date" }, { status: 400 });
  }),
});

export default http;
