import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { utcDate } from "./lib/rules";
import { sign } from "./lib/signature";

export const MAX_ATTEMPTS = 5;
const FIRST_RETRY_MS = 30_000;
const TIMEOUT_MS = 10_000;

// Runs inside the caller's transaction: the loan change and its notification are saved together or not at all.
export async function queueDelivery(ctx: MutationCtx, loanId: Id<"loans">, kind: Exclude<Doc<"deliveries">["kind"], "reminder">) {
  const deliveryId = await ctx.db.insert("deliveries", {
    key: `${kind}:${loanId}`,
    loanId,
    kind,
    status: "pending",
    attempts: 0,
    updatedAt: Date.now(),
  });
  await ctx.scheduler.runAfter(0, internal.deliveries.send, { deliveryId });
}

// Only what the email needs. No user IDs, no description, nothing about the other person.
export const payload = internalQuery({
  args: { deliveryId: v.id("deliveries") },
  handler: async (ctx, { deliveryId }) => {
    const delivery = await ctx.db.get("deliveries", deliveryId);
    if (!delivery || delivery.status !== "pending") return null;
    const loan = await ctx.db.get("loans", delivery.loanId);
    if (!loan) return null;
    const toLender = delivery.kind === "requested" || delivery.kind === "cancelled";
    const recipient = await ctx.db.get("users", toLender ? loan.lenderId : loan.borrowerId);
    const listing = await ctx.db.get("listings", loan.listingId);
    if (!recipient || !listing) return null;
    return {
      eventId: delivery.key,
      type: delivery.kind,
      recipientEmail: recipient.email,
      recipientName: recipient.name,
      toolName: listing.name,
      startDate: loan.startDate,
      endDate: loan.endDate,
    };
  },
});

export const send = internalAction({
  args: { deliveryId: v.id("deliveries") },
  handler: async (ctx, { deliveryId }) => {
    const event = await ctx.runQuery(internal.deliveries.payload, { deliveryId });
    if (!event) return;
    let error: string | undefined;
    try {
      const url = process.env.N8N_WEBHOOK_URL;
      const secret = process.env.CONVEX_TO_N8N_SECRET;
      if (!url || !secret) throw new Error("n8n is not configured");
      const body = JSON.stringify(event);
      const timestamp = String(Math.floor(Date.now() / 1000));
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-lendloop-timestamp": timestamp,
          "x-lendloop-signature": await sign(secret, timestamp, body),
        },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`n8n answered ${response.status}`);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "Unknown error";
    }
    await ctx.runMutation(internal.deliveries.recordAttempt, { deliveryId, error });
  },
});

export const recordAttempt = internalMutation({
  args: { deliveryId: v.id("deliveries"), error: v.optional(v.string()) },
  handler: async (ctx, { deliveryId, error }) => {
    const delivery = await ctx.db.get("deliveries", deliveryId);
    if (!delivery || delivery.status !== "pending") return;
    const attempts = delivery.attempts + 1;
    const updatedAt = Date.now();
    if (error === undefined) {
      await ctx.db.patch("deliveries", deliveryId, { status: "sent", attempts, lastError: undefined, updatedAt });
      return;
    }
    const gaveUp = attempts >= MAX_ATTEMPTS;
    await ctx.db.patch("deliveries", deliveryId, {
      status: gaveUp ? "failed" : "pending",
      attempts,
      lastError: error.slice(0, 200),
      updatedAt,
    });
    // Waits 30s, 1m, 2m, then 4m.
    if (!gaveUp) await ctx.scheduler.runAfter(FIRST_RETRY_MS * 2 ** (attempts - 1), internal.deliveries.send, { deliveryId });
  },
});

function reminderKey(loanId: Id<"loans">, date: string) {
  return `reminder:${loanId}:${date}`;
}

// Loans past their return date that have not had a reminder today.
export const overdue = internalQuery({
  args: {},
  handler: async (ctx) => {
    const today = utcDate();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) => q.eq("status", "approved").lt("endDate", today))
      .take(200);
    const due = [];
    for (const loan of loans) {
      const reminded = await ctx.db.query("deliveries").withIndex("by_key", (q) => q.eq("key", reminderKey(loan._id, today))).unique();
      if (reminded?.status === "sent") continue;
      const borrower = await ctx.db.get("users", loan.borrowerId);
      const listing = await ctx.db.get("listings", loan.listingId);
      if (!borrower || !listing) continue;
      due.push({
        loanId: loan._id,
        date: today,
        recipientEmail: borrower.email,
        recipientName: borrower.name,
        toolName: listing.name,
        endDate: loan.endDate,
      });
    }
    return due;
  },
});

// Safe to call twice: one row per loan per day, and a sent reminder never goes back to failed.
export const recordReminder = internalMutation({
  args: { loanId: v.string(), date: v.string(), status: v.union(v.literal("sent"), v.literal("failed")) },
  handler: async (ctx, { loanId: rawId, date, status }) => {
    const loanId = ctx.db.normalizeId("loans", rawId);
    const loan = loanId && (await ctx.db.get("loans", loanId));
    if (!loanId || !loan || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > utcDate() || date <= loan.endDate) return false;
    const key = reminderKey(loanId, date);
    const existing = await ctx.db.query("deliveries").withIndex("by_key", (q) => q.eq("key", key)).unique();
    if (!existing) {
      await ctx.db.insert("deliveries", { key, loanId, kind: "reminder", status, attempts: 1, updatedAt: Date.now() });
    } else if (existing.status !== "sent") {
      await ctx.db.patch("deliveries", existing._id, { status, attempts: existing.attempts + 1, updatedAt: Date.now() });
    }
    return true;
  },
});
