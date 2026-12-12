import type { Role } from "./constants";

export type Actor = {
  id: string;
  role: Role;
};

export type Owned = { ownerId: string };
export type LoanParties = { ownerId: string; borrowerId: string };

export function isAdmin(actor: Actor): boolean {
  return actor.role === "admin";
}

export function canCreateListing(actor: Actor): boolean {
  return actor.role === "admin" || actor.role === "member";
}

export function canEditTool(actor: Actor, tool: Owned & { status: string }): boolean {
  return actor.id === tool.ownerId && tool.status !== "removed";
}

export function canRemoveTool(actor: Actor, tool: Owned): boolean {
  return isAdmin(actor) || actor.id === tool.ownerId;
}

export function canRequestBorrow(actor: Actor, tool: Owned & { status: string }): boolean {
  return tool.status !== "removed" && actor.id !== tool.ownerId;
}

/** Approve or decline. Only the owner of the tool, even if the actor is an admin. */
export function canDecideLoan(actor: Actor, loan: Owned): boolean {
  return actor.id === loan.ownerId;
}

/** The lender confirms the tool is back. Admins do not override this. */
export function canMarkReturned(actor: Actor, loan: Owned): boolean {
  return actor.id === loan.ownerId;
}

export function canViewLoan(actor: Actor, loan: LoanParties): boolean {
  return isAdmin(actor) || actor.id === loan.ownerId || actor.id === loan.borrowerId;
}

export function canViewAllLoans(actor: Actor): boolean {
  return isAdmin(actor);
}

export function canSetTrustedLender(actor: Actor): boolean {
  return isAdmin(actor);
}

export function assertAllowed(allowed: boolean): void {
  if (!allowed) throw new Error("FORBIDDEN");
}
