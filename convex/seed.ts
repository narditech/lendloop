import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { internalMutation } from "./_generated/server";
import { utcToday } from "./lib/dates";

const SEED_PREFIX = "seed_";

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function deleteSeed(ctx: MutationCtx) {
  const users = (await ctx.db.query("users").collect()).filter((user) =>
    user.clerkId.startsWith(SEED_PREFIX),
  );
  const userIds = new Set(users.map((user) => user._id));
  const tools = (await ctx.db.query("tools").collect()).filter((tool) => userIds.has(tool.ownerId));
  const toolIds = new Set(tools.map((tool) => tool._id));
  const loans = (await ctx.db.query("loans").collect()).filter(
    (loan) => toolIds.has(loan.toolId) || userIds.has(loan.borrowerId) || userIds.has(loan.ownerId),
  );
  for (const loan of loans) {
    const events = await ctx.db
      .query("loanEvents")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .collect();
    for (const event of events) await ctx.db.delete(event._id);
    await ctx.db.delete(loan._id);
  }
  for (const tool of tools) await ctx.db.delete(tool._id);
  for (const user of users) await ctx.db.delete(user._id);
}

async function insertSeed(ctx: MutationCtx) {
  const maya = await ctx.db.insert("users", {
    clerkId: "seed_maya",
    name: "Maya Chen",
    firstName: "Maya",
    role: "member",
    trustedLender: true,
  });
  const owen = await ctx.db.insert("users", {
    clerkId: "seed_owen",
    name: "Owen Brooks",
    firstName: "Owen",
    role: "member",
    trustedLender: false,
  });
  const priya = await ctx.db.insert("users", {
    clerkId: "seed_priya",
    name: "Priya Shah",
    firstName: "Priya",
    role: "member",
    trustedLender: true,
  });

  const today = utcToday();
  const listings: Array<{
    ownerId: Id<"users">;
    name: string;
    category:
      | "Power tools"
      | "Garden"
      | "Hand tools"
      | "Ladders"
      | "Cleaning"
      | "Automotive"
      | "Kitchen"
      | "Outdoor";
    condition: "excellent" | "good" | "fair" | "worn";
    description: string;
    status: "available" | "lent";
  }> = [
    {
      ownerId: maya,
      name: "Cordless drill",
      category: "Power tools",
      condition: "excellent",
      description:
        "18V brushless drill with two batteries. The chuck is stiff for the first minute. Bits live in a labeled tin.",
      status: "available",
    },
    {
      ownerId: maya,
      name: "Hedge shears",
      category: "Garden",
      condition: "good",
      description: "Bypass shears, recently sharpened. Please wipe the sap off before you bring them back.",
      status: "available",
    },
    {
      ownerId: maya,
      name: "Shop vacuum",
      category: "Cleaning",
      condition: "good",
      description: "Wet/dry vac with a hose and two wands. The filter is clean. Empty the drum when you return it.",
      status: "available",
    },
    {
      ownerId: owen,
      name: "Extension ladder",
      category: "Ladders",
      condition: "good",
      description: "24-foot extension ladder. It lives in the side yard. Two people to carry it, please.",
      status: "available",
    },
    {
      ownerId: owen,
      name: "Stand mixer",
      category: "Kitchen",
      condition: "excellent",
      description: "Tilt-head mixer with the paddle and dough hook. No whisk — I use that too often to lend it.",
      status: "available",
    },
    {
      ownerId: priya,
      name: "Torque wrench",
      category: "Automotive",
      condition: "good",
      description: "1/2 inch drive, 20–150 ft-lb. Set it back to zero before you return it so the spring stays honest.",
      status: "available",
    },
    {
      ownerId: priya,
      name: "Circular saw",
      category: "Power tools",
      condition: "good",
      description: "Corded 7-1/4 inch saw. I'll include a fresh blade. Bring your own extension cord if you can.",
      status: "available",
    },
    {
      ownerId: priya,
      name: "Pressure washer",
      category: "Outdoor",
      condition: "fair",
      description: "Electric washer, 1800 psi. The hose leaks a little at the gun. Don't use it on wood siding.",
      status: "lent",
    },
  ];

  const toolIds = new Map<string, Id<"tools">>();
  for (const listing of listings) {
    const id = await ctx.db.insert("tools", listing);
    toolIds.set(listing.name, id);
  }

  const washer = toolIds.get("Pressure washer");
  const saw = toolIds.get("Circular saw");
  if (!washer || !saw) throw new Error("SEED_FAILED");

  const activeLoan = await ctx.db.insert("loans", {
    toolId: washer,
    borrowerId: owen,
    ownerId: priya,
    startDate: today,
    endDate: addDays(today, 3),
    status: "approved",
  });
  const requestedAt = Date.now() - 86_400_000;
  await ctx.db.insert("loanEvents", {
    loanId: activeLoan,
    type: "requested",
    actorId: owen,
    at: requestedAt,
  });
  await ctx.db.insert("loanEvents", {
    loanId: activeLoan,
    type: "approved",
    actorId: priya,
    at: requestedAt + 3_600_000,
  });

  const pending = await ctx.db.insert("loans", {
    toolId: saw,
    borrowerId: owen,
    ownerId: priya,
    startDate: addDays(today, 10),
    endDate: addDays(today, 12),
    status: "requested",
  });
  await ctx.db.insert("loanEvents", {
    loanId: pending,
    type: "requested",
    actorId: owen,
    at: Date.now(),
  });

  return { status: "seeded" as const, tools: listings.length, loans: 2 };
}

export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", "seed_maya"))
      .unique();
    if (existing) return { status: "already_seeded" as const };
    return await insertSeed(ctx);
  },
});

export const reset = internalMutation({
  args: {},
  handler: async (ctx) => {
    await deleteSeed(ctx);
    return await insertSeed(ctx);
  },
});
