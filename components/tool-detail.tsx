"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CONDITION_LABELS } from "@/convex/lib/constants";
import { errorText } from "@/lib/errors";
import { formatIsoDate } from "@/lib/format";
import { TrustedBadge, ToolStatusPill } from "@/components/status-pill";
import { useReadyUser } from "@/components/use-ready-user";
import { Button, Field, Notice, TextInput } from "@/components/ui";

export function ToolDetail({ toolId }: { toolId: string }) {
  const { ready, waitingForProfile, loading } = useReadyUser();
  const tool = useQuery(api.tools.get, ready ? { toolId: toolId as Id<"tools"> } : "skip");
  const request = useMutation(api.loans.request);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [loanId, setLoanId] = useState<string | null>(null);

  if (loading || waitingForProfile || tool === undefined) {
    return <p className="text-sm text-muted">{waitingForProfile ? "Setting up your profile…" : "Loading tool…"}</p>;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const id = await request({
        toolId: toolId as Id<"tools">,
        startDate,
        endDate,
      });
      setLoanId(id);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div>
        <Link href="/tools" className="text-sm text-muted hover:text-ink">
          Back to the board
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-4xl tracking-tight">{tool.name}</h1>
          <ToolStatusPill status={tool.status} />
        </div>
        <p className="mt-2 text-sm text-muted">{tool.category}</p>
        <p className="mt-4 text-base leading-relaxed">{tool.description}</p>
        <p className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span>
            {CONDITION_LABELS[tool.condition]} · listed by {tool.ownerFirstName}
          </span>
          {tool.trustedLender ? <TrustedBadge /> : null}
        </p>
      </div>

      {tool.blockedRanges.length > 0 ? (
        <section>
          <h2 className="font-serif text-2xl">Already booked</h2>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {tool.blockedRanges.map((range) => (
              <li key={`${range.startDate}-${range.endDate}`}>
                {formatIsoDate(range.startDate)} – {formatIsoDate(range.endDate)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {tool.isOwner ? (
        <p className="text-sm text-muted">This is your listing. Incoming requests show up under Incoming.</p>
      ) : loanId ? (
        <p className="rounded-2xl bg-pine-soft px-4 py-3 text-sm text-pine">
          Request sent.{" "}
          <Link href={`/loans/${loanId}`} className="underline">
            Open the loan
          </Link>
        </p>
      ) : (
        <form onSubmit={(event) => void submit(event)} className="space-y-4 rounded-2xl border border-line bg-card p-5">
          <h2 className="font-serif text-2xl">Ask to borrow</h2>
          <p className="text-sm text-muted">Dates are calendar days in UTC. Pickup can&apos;t be before today.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Pickup">
              <TextInput type="date" required min={tool.today} value={startDate} onChange={(event) => setStartDate(event.target.value)} />
            </Field>
            <Field label="Return">
              <TextInput type="date" required min={startDate || tool.today} value={endDate} onChange={(event) => setEndDate(event.target.value)} />
            </Field>
          </div>
          {error ? <Notice>{error}</Notice> : null}
          <Button type="submit" disabled={pending}>
            {pending ? "Sending…" : "Request this tool"}
          </Button>
        </form>
      )}
    </div>
  );
}
