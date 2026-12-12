import Link from "next/link";
import type { ReactNode } from "react";
import { LoanStatusPill } from "@/components/status-pill";
import { formatIsoDate } from "@/lib/format";

export type LoanRow = {
  id: string;
  toolName: string;
  status: "requested" | "approved" | "declined" | "returned" | "overdue";
  startDate: string;
  endDate: string;
  pastDue: boolean;
  ownerFirstName: string;
  borrowerFirstName: string;
  isOwner: boolean;
  isBorrower: boolean;
};

export function LoanRows({
  loans,
  who,
  actions,
}: {
  loans: LoanRow[];
  who: (loan: LoanRow) => string;
  actions?: (loan: LoanRow) => ReactNode;
}) {
  return (
    <ul className="space-y-3">
      {loans.map((loan) => (
        <li key={loan.id} className="rounded-2xl border border-line bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl">{loan.toolName}</h2>
              <p className="mt-1 text-sm text-muted">{who(loan)}</p>
              <p className="mt-1 text-sm">
                {formatIsoDate(loan.startDate)} – {formatIsoDate(loan.endDate)}
              </p>
            </div>
            <LoanStatusPill status={loan.status} pastDue={loan.pastDue} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link href={`/loans/${loan.id}`} className="text-sm font-medium text-oxide hover:text-oxide-dark">
              Activity
            </Link>
            {actions ? actions(loan) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
