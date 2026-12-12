"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { LoanRows } from "@/components/loan-rows";
import { useReadyUser } from "@/components/use-ready-user";
import { Empty } from "@/components/ui";

export function MyRequests() {
  const { ready, loading, waitingForProfile } = useReadyUser();
  const loans = useQuery(api.loans.mine, ready ? {} : "skip");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-4xl tracking-tight">My requests</h1>
        <p className="mt-2 text-sm text-muted">Tools you asked to borrow. The lender approves, declines, and marks the return.</p>
      </div>
      {loading || waitingForProfile || loans === undefined ? (
        <p className="text-sm text-muted">{waitingForProfile ? "Setting up your profile…" : "Loading requests…"}</p>
      ) : loans.length === 0 ? (
        <Empty title="No requests yet" body="Browse the board and ask for a tool on the days you need it." />
      ) : (
        <LoanRows loans={loans} who={(loan) => `From ${loan.ownerFirstName}`} />
      )}
    </div>
  );
}
