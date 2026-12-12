"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { errorText } from "@/lib/errors";
import { formatIsoDate } from "@/lib/format";
import { LoanStatusPill, ToolStatusPill, TrustedBadge } from "@/components/status-pill";
import { useReadyUser } from "@/components/use-ready-user";
import { Button, Empty, Notice } from "@/components/ui";

export function AdminPanel() {
  const { me, ready, loading, waitingForProfile } = useReadyUser();
  const isAdmin = me?.role === "admin";
  const loans = useQuery(api.loans.listAll, isAdmin ? {} : "skip");
  const users = useQuery(api.users.listForAdmin, isAdmin ? {} : "skip");
  const tools = useQuery(api.tools.listForAdmin, isAdmin ? {} : "skip");
  const setTrusted = useMutation(api.users.setTrustedLender);
  const remove = useMutation(api.tools.remove);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  async function run(id: string, action: () => Promise<unknown>) {
    setError(null);
    setPending(id);
    try {
      await action();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setPending(null);
    }
  }

  if (loading || waitingForProfile) {
    return <p className="text-sm text-muted">{waitingForProfile ? "Setting up your profile…" : "Loading…"}</p>;
  }
  if (!ready || !isAdmin) {
    return <Empty title="Admins only" body="This page lists every loan and can mark a neighbor as a trusted lender." />;
  }

  return (
    <div className="space-y-10">
      <div>
        <h1 className="font-serif text-4xl tracking-tight">Admin</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          You can remove a listing, read every loan, and mark a trusted lender. Approving a request stays with the person who owns the tool.
        </p>
      </div>
      {error ? <Notice>{error}</Notice> : null}

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Lenders</h2>
        {users === undefined ? (
          <p className="text-sm text-muted">Loading lenders…</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {users.map((user) => (
              <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{user.name}</p>
                  <p className="text-sm text-muted">{user.role === "admin" ? "Admin" : "Member"}</p>
                </div>
                <div className="flex items-center gap-3">
                  {user.trustedLender ? <TrustedBadge /> : null}
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={pending === user.id}
                    onClick={() =>
                      void run(user.id, () =>
                        setTrusted({ userId: user.id, trusted: !user.trustedLender }),
                      )
                    }
                  >
                    {user.trustedLender ? "Remove trust" : "Mark trusted"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Listings</h2>
        {tools === undefined ? (
          <p className="text-sm text-muted">Loading listings…</p>
        ) : tools.length === 0 ? (
          <Empty title="No listings" body="When neighbors list tools, they show up here." />
        ) : (
          <ul className="space-y-3">
            {tools.map((tool) => (
              <li key={tool.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card p-4">
                <div>
                  <p className="font-medium">{tool.name}</p>
                  <p className="text-sm text-muted">
                    {tool.category} · {tool.ownerName}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <ToolStatusPill status={tool.status} />
                  <Button
                    type="button"
                    variant="quiet"
                    disabled={pending === tool.id}
                    onClick={() => void run(tool.id, () => remove({ toolId: tool.id }))}
                  >
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">All loans</h2>
        {loans === undefined ? (
          <p className="text-sm text-muted">Loading loans…</p>
        ) : loans.length === 0 ? (
          <Empty title="No loans" body="Requests, approvals, and returns will be listed here." />
        ) : (
          <ul className="space-y-3">
            {loans.map((loan) => (
              <li key={loan.id} className="rounded-2xl border border-line bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Link href={`/loans/${loan.id}`} className="font-serif text-2xl hover:text-oxide">
                      {loan.toolName}
                    </Link>
                    <p className="mt-1 text-sm text-muted">
                      {loan.borrowerName} borrowing from {loan.ownerName}
                    </p>
                    <p className="text-sm">
                      {formatIsoDate(loan.startDate)} – {formatIsoDate(loan.endDate)}
                    </p>
                  </div>
                  <LoanStatusPill status={loan.status} pastDue={loan.pastDue} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
