import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { MAX_ATTEMPTS } from "../convex/deliveries";
import { sign, verify } from "../convex/lib/signature";
import { NOW, setup } from "./setup";

const OUT = "test-convex-to-n8n";
const IN = "test-n8n-to-convex";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.stubEnv("N8N_WEBHOOK_URL", "http://n8n.test/webhook");
  vi.stubEnv("CONVEX_TO_N8N_SECRET", OUT);
  vi.stubEnv("N8N_TO_CONVEX_SECRET", IN);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

type App = Awaited<ReturnType<typeof setup>>;
const rows = (t: App["t"]) => t.run((ctx) => ctx.db.query("deliveries").collect());

async function post(t: App["t"], path: string, data: unknown, secret = IN) {
  const body = JSON.stringify(data);
  const timestamp = String(Math.floor(Date.now() / 1000));
  return await t.fetch(path, {
    method: "POST",
    headers: { "x-lendloop-timestamp": timestamp, "x-lendloop-signature": await sign(secret, timestamp, body) },
    body,
  });
}

test("signatures reject a wrong secret, a changed body and an old timestamp", async () => {
  const now = NOW.getTime();
  const at = String(now / 1000);
  const signature = await sign("secret", at, "body");
  expect(await verify("secret", at, signature, "body", now)).toBe(true);
  expect(await verify("other", at, signature, "body", now)).toBe(false);
  expect(await verify("secret", at, signature, "changed", now)).toBe(false);
  expect(await verify("secret", at, signature, "body", now + 301_000)).toBe(false);
  expect(await verify("secret", null, signature, "body", now)).toBe(false);
});

test("a request sends one signed webhook with only the needed fields", async () => {
  const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response("ok"));
  vi.stubGlobal("fetch", fetchMock);
  const { t, borrower, ask } = await setup();
  await ask(borrower, "2027-03-12", "2027-03-14");
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const init = fetchMock.mock.calls[0][1];
  const headers = init.headers as Record<string, string>;
  const body = init.body as string;
  expect(await verify(OUT, headers["x-lendloop-timestamp"], headers["x-lendloop-signature"], body)).toBe(true);
  expect(Object.keys(JSON.parse(body)).sort()).toEqual(
    ["endDate", "eventId", "recipientEmail", "recipientName", "startDate", "toolName", "type"],
  );
  expect(JSON.parse(body).recipientEmail).toBe("lena@example.com");
  expect((await rows(t))[0]).toMatchObject({ status: "sent", attempts: 1 });
});

test("with n8n down the request is saved, retried, then marked failed", async () => {
  const fetchMock = vi.fn(async () => {
    throw new Error("connection refused");
  });
  vi.stubGlobal("fetch", fetchMock);
  const { t, borrower, ask } = await setup();
  await ask(borrower, "2027-03-12", "2027-03-14");
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect((await borrower.query(api.loans.myRequests, {}))[0].status).toBe("pending");
  expect(fetchMock).toHaveBeenCalledTimes(MAX_ATTEMPTS);
  expect((await rows(t))[0]).toMatchObject({ status: "failed", attempts: MAX_ATTEMPTS, lastError: "connection refused" });
});

test("overdue endpoint needs a signature and a repeated write-back makes one record", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("ok")));
  const { t, lender, borrower, ask } = await setup();
  const loanId = await ask(borrower, "2027-03-10", "2027-03-11");
  await lender.mutation(api.loans.approve, { loanId });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  vi.setSystemTime(new Date("2027-03-13T09:00:00Z"));

  expect((await t.fetch("/n8n/overdue", { method: "POST", body: "{}" })).status).toBe(401);
  expect((await post(t, "/n8n/overdue", {}, OUT)).status).toBe(401);
  const { loans } = await (await post(t, "/n8n/overdue", {})).json();
  expect(loans).toHaveLength(1);
  expect(loans[0]).toMatchObject({ loanId, date: "2027-03-13", recipientEmail: "bo@example.com" });

  const writeBack = { loanId, date: "2027-03-13", status: "sent" };
  expect((await post(t, "/n8n/reminders", writeBack)).status).toBe(200);
  expect((await post(t, "/n8n/reminders", writeBack)).status).toBe(200);
  expect((await post(t, "/n8n/reminders", { ...writeBack, status: "failed" })).status).toBe(200);
  const reminders = (await rows(t)).filter((row) => row.kind === "reminder");
  expect(reminders).toHaveLength(1);
  expect(reminders[0].status).toBe("sent");
  expect((await (await post(t, "/n8n/overdue", {})).json()).loans).toEqual([]);
});

test("write-back refuses bad input", async () => {
  const { t } = await setup();
  expect((await post(t, "/n8n/reminders", { loanId: "nope", date: "2027-03-10", status: "sent" })).status).toBe(400);
  expect((await post(t, "/n8n/reminders", { status: "sent" })).status).toBe(400);
  expect((await post(t, "/n8n/reminders", null)).status).toBe(400);
});
