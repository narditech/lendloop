import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Actor } from "./authz";

type Identity = {
  subject: string;
  name?: string | undefined;
  givenName?: string | undefined;
  nickname?: string | undefined;
};

export function profileFromIdentity(identity: Identity): { name: string; firstName: string } {
  const name = (identity.name ?? identity.nickname ?? "Neighbor").trim().slice(0, 80) || "Neighbor";
  const firstName =
    (identity.givenName ?? name.split(/\s+/)[0] ?? "Neighbor").trim().slice(0, 40) || "Neighbor";
  return { name, firstName };
}

export function adminClerkIds(): string[] {
  return (process.env.LENDLOOP_ADMIN_CLERK_IDS ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export async function findCurrentUser(ctx: QueryCtx | MutationCtx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique();
}

export async function requireUser(ctx: QueryCtx | MutationCtx): Promise<Doc<"users">> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("UNAUTHENTICATED");
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique();
  if (!user) throw new Error("UNPROVISIONED");
  return user;
}

export function actorFrom(user: Doc<"users">): Actor {
  return { id: user._id, role: user.role };
}
