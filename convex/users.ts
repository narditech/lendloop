import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { actorFrom, adminClerkIds, findCurrentUser, profileFromIdentity, requireUser } from "./lib/session";
import { assertAllowed, canSetTrustedLender, canViewAllLoans } from "./lib/authz";

export const current = query({
  args: {},
  handler: async (ctx) => {
    const user = await findCurrentUser(ctx);
    if (!user) return null;
    return {
      id: user._id,
      firstName: user.firstName,
      name: user.name,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});

export const ensureCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("UNAUTHENTICATED");
    const profile = profileFromIdentity(identity);
    const promote = adminClerkIds().includes(identity.subject);
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, {
        name: profile.name,
        firstName: profile.firstName,
        role: promote ? "admin" : existing.role,
      });
      return existing._id;
    }
    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      name: profile.name,
      firstName: profile.firstName,
      role: promote ? "admin" : "member",
      trustedLender: false,
    });
  },
});

export const listForAdmin = query({
  args: {},
  handler: async (ctx) => {
    const actor = actorFrom(await requireUser(ctx));
    assertAllowed(canViewAllLoans(actor));
    const users = await ctx.db.query("users").collect();
    return users
      .map((user) => ({
        id: user._id,
        name: user.name,
        firstName: user.firstName,
        role: user.role,
        trustedLender: user.trustedLender,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const setTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    trusted: v.boolean(),
  },
  handler: async (ctx, args) => {
    const actor = actorFrom(await requireUser(ctx));
    assertAllowed(canSetTrustedLender(actor));
    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("NOT_FOUND");
    await ctx.db.patch(user._id, { trustedLender: args.trusted });
    return { id: user._id, trustedLender: args.trusted };
  },
});
