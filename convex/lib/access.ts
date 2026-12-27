import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { fail } from "./rules";

type Ctx = QueryCtx | MutationCtx;

// The caller is always read from the verified Clerk token, never from arguments.
export async function findUser(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
}

export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const user = await findUser(ctx);
  if (!user) fail("UNAUTHENTICATED", "Sign in to continue.");
  return user;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") fail("FORBIDDEN", "Only an admin can do this.");
  return user;
}

export async function requireListing(ctx: Ctx, id: Id<"listings">): Promise<Doc<"listings">> {
  const listing = await ctx.db.get("listings", id);
  if (!listing || listing.removed) fail("NOT_FOUND", "This tool is no longer listed.");
  return listing;
}

// A stranger gets the same answer for a missing loan and for someone else's loan.
export async function requireLoanAs(
  ctx: Ctx,
  id: Id<"loans">,
  side: "borrowerId" | "lenderId",
  userId: Id<"users">,
): Promise<Doc<"loans">> {
  const loan = await ctx.db.get("loans", id);
  if (!loan || loan[side] !== userId) fail("NOT_FOUND", "Loan not found.");
  return loan;
}
