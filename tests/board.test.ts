/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { canonicalJson, signPayload } from "../convex/lib/hmac";
import { utcToday } from "../convex/lib/dates";

const modules = import.meta.glob(["../convex/**/*.ts", "../convex/**/*.js", "!../convex/**/*.d.ts"]);

const SECRET = "board-test-secret";
const originalAdminIds = process.env.LENDLOOP_ADMIN_CLERK_IDS;
const originalSecret = process.env.LENDLOOP_HMAC_SECRET;

function testBackend() {
  return convexTest(schema, modules);
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function signedPost(body: unknown) {
  const raw = canonicalJson(body);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = await signPayload(SECRET, timestamp, raw);
  return {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-lendloop-timestamp": timestamp,
      "x-lendloop-signature": signature,
    },
    body: raw,
  };
}

afterEach(() => {
  vi.useRealTimers();
  if (originalAdminIds === undefined) delete process.env.LENDLOOP_ADMIN_CLERK_IDS;
  else process.env.LENDLOOP_ADMIN_CLERK_IDS = originalAdminIds;
  if (originalSecret === undefined) delete process.env.LENDLOOP_HMAC_SECRET;
  else process.env.LENDLOOP_HMAC_SECRET = originalSecret;
});

describe("Convex authorization", () => {
  it("rejects anonymous access and keeps the public catalog to name and category", async () => {
    const t = testBackend();
    await expect(t.query(api.tools.browse, {})).rejects.toThrow("UNAUTHENTICATED");
    await expect(t.mutation(api.tools.create, {
      name: "Drill",
      category: "Power tools",
      condition: "good",
      description: "A drill.",
    })).rejects.toThrow("UNAUTHENTICATED");
    expect(await t.query(api.tools.listPublic, {})).toEqual([]);
  });

  it("stops a member from borrowing their own tool, viewing every loan, or removing someone else's listing", async () => {
    const t = testBackend();
    const maya = t.withIdentity({ subject: "clerk_maya", name: "Maya Chen", givenName: "Maya" });
    const owen = t.withIdentity({ subject: "clerk_owen", name: "Owen Brooks", givenName: "Owen" });
    await maya.mutation(api.users.ensureCurrentUser, {});
    await owen.mutation(api.users.ensureCurrentUser, {});
    const toolId = await maya.mutation(api.tools.create, {
      name: "Cordless drill",
      category: "Power tools",
      condition: "excellent",
      description: "Two batteries in the tin.",
    });
    const today = utcToday();
    await expect(
      maya.mutation(api.loans.request, {
        toolId,
        startDate: today,
        endDate: addDays(today, 2),
      }),
    ).rejects.toThrow("OWN_TOOL");
    await expect(owen.query(api.loans.listAll, {})).rejects.toThrow("FORBIDDEN");
    await expect(owen.mutation(api.tools.remove, { toolId })).rejects.toThrow("FORBIDDEN");
    await expect(owen.mutation(api.users.setTrustedLender, { userId: (await maya.query(api.users.current, {}))!.id, trusted: true })).rejects.toThrow("FORBIDDEN");

    const publicTools = await t.query(api.tools.listPublic, {});
    expect(publicTools).toEqual([{ name: "Cordless drill", category: "Power tools" }]);
    for (const card of publicTools) {
      expect(Object.keys(card).sort()).toEqual(["category", "name"]);
    }
  });

  it("rejects overlapping approvals and allows a later range", async () => {
    const t = testBackend();
    const maya = t.withIdentity({ subject: "clerk_maya", name: "Maya Chen", givenName: "Maya" });
    const owen = t.withIdentity({ subject: "clerk_owen", name: "Owen Brooks", givenName: "Owen" });
    const priya = t.withIdentity({ subject: "clerk_priya", name: "Priya Shah", givenName: "Priya" });
    await maya.mutation(api.users.ensureCurrentUser, {});
    await owen.mutation(api.users.ensureCurrentUser, {});
    await priya.mutation(api.users.ensureCurrentUser, {});
    const toolId = await maya.mutation(api.tools.create, {
      name: "Hedge shears",
      category: "Garden",
      condition: "good",
      description: "Freshly sharpened.",
    });
    const today = utcToday();
    const first = await owen.mutation(api.loans.request, {
      toolId,
      startDate: addDays(today, 1),
      endDate: addDays(today, 3),
    });
    const overlap = await priya.mutation(api.loans.request, {
      toolId,
      startDate: addDays(today, 3),
      endDate: addDays(today, 4),
    });
    const later = await priya.mutation(api.loans.request, {
      toolId,
      startDate: addDays(today, 10),
      endDate: addDays(today, 11),
    });
    await maya.mutation(api.loans.decide, { loanId: first, decision: "approved" });
    await expect(maya.mutation(api.loans.decide, { loanId: overlap, decision: "approved" })).rejects.toThrow("OVERLAP");
    await maya.mutation(api.loans.decide, { loanId: later, decision: "approved" });
    const detail = await owen.query(api.loans.get, { loanId: first });
    expect(detail.events.map((event) => event.type)).toEqual(["requested", "approved"]);
    await expect(owen.mutation(api.loans.markReturned, { loanId: first })).rejects.toThrow("FORBIDDEN");
    await maya.mutation(api.loans.markReturned, { loanId: first });
    const returned = await maya.query(api.loans.get, { loanId: first });
    expect(returned.status).toBe("returned");
    expect(returned.events.map((event) => event.type)).toEqual(["requested", "approved", "returned"]);
  });

  it("shows a tool as lent once a loan approved ahead of time starts, until it is returned", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T12:00:00Z"));
    const t = testBackend();
    const maya = t.withIdentity({ subject: "clerk_maya", name: "Maya Chen", givenName: "Maya" });
    const owen = t.withIdentity({ subject: "clerk_owen", name: "Owen Brooks", givenName: "Owen" });
    await maya.mutation(api.users.ensureCurrentUser, {});
    await owen.mutation(api.users.ensureCurrentUser, {});
    const toolId = await maya.mutation(api.tools.create, {
      name: "Ladder",
      category: "Ladders",
      condition: "good",
      description: "Six steps.",
    });
    const loanId = await owen.mutation(api.loans.request, { toolId, startDate: "2026-06-03", endDate: "2026-06-04" });
    await maya.mutation(api.loans.decide, { loanId, decision: "approved" });
    const listed = async () => (await t.query(api.tools.listPublic, {})).length;
    expect(await listed()).toBe(1);

    for (const day of ["2026-06-03", "2026-06-04", "2026-06-05"]) {
      vi.setSystemTime(new Date(`${day}T00:01:00Z`));
      await t.mutation(internal.tools.refreshAvailability, {});
      expect(await listed()).toBe(0);
    }

    await maya.mutation(api.loans.markReturned, { loanId });
    expect(await listed()).toBe(1);
  });

  it("lets an admin remove a listing and mark a trusted lender, and keeps loan decisions with the owner", async () => {
    process.env.LENDLOOP_ADMIN_CLERK_IDS = "clerk_fran";
    const t = testBackend();
    const fran = t.withIdentity({ subject: "clerk_fran", name: "Francisco Nardi", givenName: "Francisco" });
    const maya = t.withIdentity({ subject: "clerk_maya", name: "Maya Chen", givenName: "Maya" });
    await fran.mutation(api.users.ensureCurrentUser, {});
    await maya.mutation(api.users.ensureCurrentUser, {});
    const me = await fran.query(api.users.current, {});
    expect(me?.role).toBe("admin");
    const toolId = await maya.mutation(api.tools.create, {
      name: "Shop vacuum",
      category: "Cleaning",
      condition: "good",
      description: "Empty the drum.",
    });
    const mayaId = (await maya.query(api.users.current, {}))!.id;
    await fran.mutation(api.users.setTrustedLender, { userId: mayaId, trusted: true });
    const [card] = await fran.query(api.tools.browse, { availability: "all" });
    expect(card?.trustedLender).toBe(true);
    const today = utcToday();
    const loanId = await fran.mutation(api.loans.request, {
      toolId,
      startDate: addDays(today, 2),
      endDate: addDays(today, 3),
    });
    await expect(fran.mutation(api.loans.decide, { loanId, decision: "approved" })).rejects.toThrow("FORBIDDEN");
    await fran.mutation(api.tools.remove, { toolId });
    await expect(maya.query(api.tools.get, { toolId })).rejects.toThrow("NOT_FOUND");
    expect(await t.query(api.tools.listPublic, {})).toEqual([]);
  });

  it("writes an overdue reminder once when the same ack is replayed", async () => {
    process.env.LENDLOOP_HMAC_SECRET = SECRET;
    const t = testBackend();
    const maya = t.withIdentity({ subject: "clerk_maya", name: "Maya Chen", givenName: "Maya" });
    const owen = t.withIdentity({ subject: "clerk_owen", name: "Owen Brooks", givenName: "Owen" });
    await maya.mutation(api.users.ensureCurrentUser, {});
    await owen.mutation(api.users.ensureCurrentUser, {});
    const toolId = await maya.mutation(api.tools.create, {
      name: "Extension ladder",
      category: "Ladders",
      condition: "good",
      description: "Two people to carry it.",
    });
    const today = utcToday();
    const loanId = await owen.mutation(api.loans.request, {
      toolId,
      startDate: today,
      endDate: today,
    });
    await maya.mutation(api.loans.decide, { loanId, decision: "approved" });
    await t.run(async (ctx) => {
      await ctx.db.patch(loanId, { endDate: addDays(today, -1) });
    });

    const unsigned = await t.fetch("/n8n/overdue", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: canonicalJson({ op: "list-overdue" }),
    });
    expect(unsigned.status).toBe(401);

    const listed = await t.fetch("/n8n/overdue", await signedPost({ op: "list-overdue" }));
    expect(listed.status).toBe(200);
    const listedBody = (await listed.json()) as {
      loans: Array<{ loanId: string }>;
      asOf: string;
    };
    expect(listed.headers.get("x-lendloop-signature")).toMatch(/^[0-9a-f]{64}$/);
    expect(listedBody.loans.map((loan) => loan.loanId)).toEqual([loanId]);
    expect(JSON.stringify(listedBody)).not.toMatch(/email|phone|@/i);

    const ackInit = await signedPost({
      op: "ack-overdue",
      asOf: listedBody.asOf,
      loanIds: [loanId],
    });
    const firstAck = await t.fetch("/n8n/overdue/ack", ackInit);
    const secondAck = await t.fetch("/n8n/overdue/ack", ackInit);
    expect(firstAck.status).toBe(200);
    expect(secondAck.status).toBe(200);
    const firstBody = (await firstAck.json()) as { applied: number };
    const secondBody = (await secondAck.json()) as { duplicates: number };
    expect(firstBody.applied).toBe(1);
    expect(secondBody.duplicates).toBe(1);

    const detail = await maya.query(api.loans.get, { loanId });
    expect(detail.status).toBe("overdue");
    const types = detail.events.map((event) => event.type);
    expect(types.filter((type) => type === "overdue")).toHaveLength(1);
    expect(types.filter((type) => type === "reminder_sent")).toHaveLength(1);
  });
});
