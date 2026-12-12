"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorText } from "@/lib/errors";
import { LoanRows, type LoanRow } from "@/components/loan-rows";
import { useReadyUser } from "@/components/use-ready-user";
import { Button, Empty, Notice, Select } from "@/components/ui";

const filters = ["requested", "approved", "overdue", "returned", "declined", "all"] as const;

export function Incoming() {
  const { ready, loading, waitingForProfile } = useReadyUser();
  const [status, setStatus] = useState<(typeof filters)[number]>("requested");
  const loans = useQuery(api.loans.incoming, ready ? { status } : "skip");
  const decide = useMutation(api.loans.decide);
  const markReturned = useMutation(api.loans.markReturned);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function run(loanId: string, action: () => Promise<unknown>) {
    setError(null);
    setPendingId(loanId);
    try {
      await action();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl tracking-tight">Incoming</h1>
          <p className="mt-2 text-sm text-muted">Requests on tools you listed. Only you can approve them.</p>
        </div>
        <label className="text-sm">
          <span className="mb-1.5 block font-medium">Show</span>
          <Select value={status} onChange={(event) => setStatus(event.target.value as (typeof filters)[number])}>
            {filters.map((filter) => (
              <option key={filter} value={filter}>
                {filter === "all" ? "All" : filter[0]!.toUpperCase() + filter.slice(1)}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {error ? <Notice>{error}</Notice> : null}
      {loading || waitingForProfile || loans === undefined ? (
        <p className="text-sm text-muted">{waitingForProfile ? "Setting up your profile…" : "Loading requests…"}</p>
      ) : loans.length === 0 ? (
        <Empty title="Nothing in this pile" body="New requests land here. You'll also get a signed webhook when n8n is connected." />
      ) : (
        <LoanRows
          loans={loans}
          who={(loan) => `${loan.borrowerFirstName} asked to borrow this`}
          actions={(loan) => <LoanActions loan={loan} pending={pendingId === loan.id} onRun={run} decide={decide} markReturned={markReturned} />}
        />
      )}
    </div>
  );
}

function LoanActions({
  loan,
  pending,
  onRun,
  decide,
  markReturned,
}: {
  loan: LoanRow;
  pending: boolean;
  onRun: (loanId: string, action: () => Promise<unknown>) => Promise<void>;
  decide: (args: { loanId: Id<"loans">; decision: "approved" | "declined" }) => Promise<unknown>;
  markReturned: (args: { loanId: Id<"loans"> }) => Promise<unknown>;
}) {
  const loanId = loan.id as Id<"loans">;
  if (loan.status === "requested") {
    return (
      <>
        <Button type="button" disabled={pending} onClick={() => void onRun(loan.id, () => decide({ loanId, decision: "approved" }))}>
          Approve
        </Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={() => void onRun(loan.id, () => decide({ loanId, decision: "declined" }))}>
          Decline
        </Button>
      </>
    );
  }
  if (loan.status === "approved" || loan.status === "overdue") {
    return (
      <Button type="button" disabled={pending} onClick={() => void onRun(loan.id, () => markReturned({ loanId }))}>
        Mark returned
      </Button>
    );
  }
  return null;
}
