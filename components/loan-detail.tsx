"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { EVENT_LABELS } from "@/convex/lib/constants";
import { errorText } from "@/lib/errors";
import { formatIsoDate, formatWhen } from "@/lib/format";
import { LoanStatusPill, TrustedBadge } from "@/components/status-pill";
import { useReadyUser } from "@/components/use-ready-user";
import { Button, Notice } from "@/components/ui";

export function LoanDetail({ loanId }: { loanId: string }) {
  const { ready, loading, waitingForProfile } = useReadyUser();
  const loan = useQuery(api.loans.get, ready ? { loanId: loanId as Id<"loans"> } : "skip");
  const decide = useMutation(api.loans.decide);
  const markReturned = useMutation(api.loans.markReturned);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    setPending(true);
    try {
      await action();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setPending(false);
    }
  }

  if (loading || waitingForProfile || loan === undefined) {
    return <p className="text-sm text-muted">{waitingForProfile ? "Setting up your profile…" : "Loading loan…"}</p>;
  }

  const id = loan.id;
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div>
        <Link href={loan.isOwner ? "/me/incoming" : "/me/requests"} className="text-sm text-muted hover:text-ink">
          Back
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-4xl tracking-tight">{loan.toolName}</h1>
          <LoanStatusPill status={loan.status} pastDue={loan.pastDue} />
        </div>
        <p className="mt-2 text-sm text-muted">{loan.category}</p>
        <p className="mt-4 text-sm">
          {formatIsoDate(loan.startDate)} – {formatIsoDate(loan.endDate)}
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span>
            {loan.borrowerFirstName} borrowing from {loan.ownerFirstName}
          </span>
          {loan.trustedLender ? <TrustedBadge /> : null}
        </p>
      </div>
      {error ? <Notice>{error}</Notice> : null}
      {loan.isOwner && loan.status === "requested" ? (
        <div className="flex flex-wrap gap-3">
          <Button type="button" disabled={pending} onClick={() => void run(() => decide({ loanId: id, decision: "approved" }))}>
            Approve
          </Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={() => void run(() => decide({ loanId: id, decision: "declined" }))}>
            Decline
          </Button>
        </div>
      ) : null}
      {loan.isOwner && (loan.status === "approved" || loan.status === "overdue") ? (
        <Button type="button" disabled={pending} onClick={() => void run(() => markReturned({ loanId: id }))}>
          Mark returned
        </Button>
      ) : null}
      <section>
        <h2 className="font-serif text-2xl">Activity</h2>
        <ol className="mt-4 space-y-4 border-l border-line pl-4">
          {loan.events.map((event) => (
            <li key={event.id} className="relative">
              <span className="absolute -left-[1.3rem] top-1.5 h-2.5 w-2.5 rounded-full bg-oxide" aria-hidden="true" />
              <p className="font-medium">{EVENT_LABELS[event.type]}</p>
              <p className="text-sm text-muted">
                {formatWhen(event.at)}
                {event.actorFirstName ? ` · ${event.actorFirstName}` : event.source ? " · LendLoop" : ""}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
