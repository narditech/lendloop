import type { Metadata } from "next";
import { LoanDetail } from "@/components/loan-detail";

export const metadata: Metadata = { title: "Loan" };

export default async function LoanPage({ params }: { params: Promise<{ loanId: string }> }) {
  const { loanId } = await params;
  return <LoanDetail loanId={loanId} />;
}
