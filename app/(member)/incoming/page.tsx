"use client";

import { useMutation, useQuery } from "convex/react";
import { LoanCard, type Loan } from "@/components/loan-card";
import { List, PageTitle } from "@/components/ui";
import { api } from "@/convex/_generated/api";
import { useSubmit, useToday } from "@/lib/hooks";

export default function Incoming() {
  const loans = useQuery(api.loans.incoming);
  return (
    <>
      <PageTitle title="Incoming requests" />
      <List items={loans} empty="Nobody has asked to borrow your tools yet.">
        {(loan) => <IncomingLoan key={loan._id} loan={loan} />}
      </List>
    </>
  );
}

function IncomingLoan({ loan }: { loan: Loan }) {
  const today = useToday();
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const { busy, error, submit } = useSubmit();
  const args = { loanId: loan._id };

  return (
    <LoanCard loan={loan} people={`For ${loan.borrowerName}`} error={error}>
      {loan.status === "pending" && (
        <>
          <button
            className="button button-primary"
            disabled={busy}
            onClick={() => void submit(() => approve(args))}
          >
            Approve
          </button>
          <button
            className="button button-quiet"
            disabled={busy}
            onClick={() => void submit(() => decline(args))}
          >
            Decline
          </button>
        </>
      )}
      {loan.status === "approved" && loan.startDate <= today && (
        <button
          className="button button-primary"
          disabled={busy}
          onClick={() => void submit(() => markReturned(args))}
        >
          Mark as returned
        </button>
      )}
    </LoanCard>
  );
}
