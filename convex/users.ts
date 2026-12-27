import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { findUser, requireAdmin } from "./lib/access";
import { fail } from "./lib/rules";

// Called after sign-in. Role and trust are never taken from the client or updated here.
export const store = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) fail("UNAUTHENTICATED", "Sign in to continue.");
    if (!identity.email) fail("INVALID", "Your account needs an email address.");
    const profile = { name: identity.givenName ?? identity.name ?? "Neighbour", email: identity.email };
    const user = await findUser(ctx);
    if (user) {
      if (user.name !== profile.name || user.email !== profile.email) await ctx.db.patch("users", user._id, profile);
      return user._id;
    }
    return await ctx.db.insert("users", {
      ...profile,
      tokenIdentifier: identity.tokenIdentifier,
      role: "user",
      trustedLender: false,
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await findUser(ctx);
    return user && { _id: user._id, name: user.name, role: user.role, trustedLender: user.trustedLender };
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    if (!(await ctx.db.get("users", userId))) fail("NOT_FOUND", "User not found.");
    await ctx.db.patch("users", userId, { trustedLender: trusted });
  },
});

// Internal: run from the Convex CLI or dashboard, never reachable from the browser.
export const makeAdmin = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const matches = (await ctx.db.query("users").collect()).filter((user) => user.email === email);
    if (matches.length !== 1) fail("NOT_FOUND", `Expected one user with that email, found ${matches.length}.`);
    await ctx.db.patch("users", matches[0]._id, { role: "admin" });
  },
});
