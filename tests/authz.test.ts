import { describe, expect, it } from "vitest";
import {
  assertAllowed,
  canCreateListing,
  canDecideLoan,
  canEditTool,
  canMarkReturned,
  canRemoveTool,
  canRequestBorrow,
  canSetTrustedLender,
  canViewAllLoans,
  canViewLoan,
  type Actor,
} from "../convex/lib/authz";

const member: Actor = { id: "user_member", role: "member" };
const other: Actor = { id: "user_other", role: "member" };
const admin: Actor = { id: "user_admin", role: "admin" };
const tool = { ownerId: member.id, status: "available" };
const loan = { ownerId: member.id, borrowerId: other.id };

describe("authorization", () => {
  it("lets a member act on their own listing and not on someone else's", () => {
    expect(canCreateListing(member)).toBe(true);
    expect(canEditTool(member, tool)).toBe(true);
    expect(canEditTool(other, tool)).toBe(false);
    expect(canEditTool(admin, tool)).toBe(false);
    expect(canEditTool(member, { ...tool, status: "removed" })).toBe(false);
    expect(canRemoveTool(member, tool)).toBe(true);
    expect(canRemoveTool(other, tool)).toBe(false);
    expect(canRemoveTool(admin, tool)).toBe(true);
  });

  it("stops a neighbor from borrowing their own tool", () => {
    expect(canRequestBorrow(other, tool)).toBe(true);
    expect(canRequestBorrow(member, tool)).toBe(false);
    expect(canRequestBorrow(admin, { ...tool, status: "removed" })).toBe(false);
  });

  it("lets only the lender approve, decline, and mark returned", () => {
    expect(canDecideLoan(member, loan)).toBe(true);
    expect(canDecideLoan(other, loan)).toBe(false);
    expect(canDecideLoan(admin, loan)).toBe(false);
    expect(canMarkReturned(member, loan)).toBe(true);
    expect(canMarkReturned(other, loan)).toBe(false);
    expect(canMarkReturned(admin, loan)).toBe(false);
  });

  it("lets participants and admins read a loan, and only admins read every loan or set trust", () => {
    expect(canViewLoan(member, loan)).toBe(true);
    expect(canViewLoan(other, loan)).toBe(true);
    expect(canViewLoan(admin, loan)).toBe(true);
    expect(canViewLoan({ id: "stranger", role: "member" }, loan)).toBe(false);
    expect(canViewAllLoans(admin)).toBe(true);
    expect(canViewAllLoans(member)).toBe(false);
    expect(canSetTrustedLender(admin)).toBe(true);
    expect(canSetTrustedLender(member)).toBe(false);
  });

  it("throws FORBIDDEN when a check fails", () => {
    expect(() => assertAllowed(true)).not.toThrow();
    expect(() => assertAllowed(false)).toThrow("FORBIDDEN");
  });
});
