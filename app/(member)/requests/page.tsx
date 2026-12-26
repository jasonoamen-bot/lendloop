"use client";

import { useMutation, useQuery } from "convex/react";
import { LoanCard, type Loan } from "@/components/loan-card";
import { ConfirmButton, List, PageTitle } from "@/components/ui";
import { api } from "@/convex/_generated/api";
import { useSubmit, useToday } from "@/lib/hooks";

export default function Requests() {
  const loans = useQuery(api.loans.myRequests);
  return (
    <>
      <PageTitle title="My requests" />
      <List
        items={loans}
        empty="You have not asked to borrow anything yet. Browse the tools to start."
      >
        {(loan) => <Request key={loan._id} loan={loan} />}
      </List>
    </>
  );
}

function Request({ loan }: { loan: Loan }) {
  const today = useToday();
  const cancel = useMutation(api.loans.cancel);
  const { busy, error, submit } = useSubmit();
  const canCancel =
    loan.status === "pending" ||
    (loan.status === "approved" && loan.startDate > today);
  return (
    <LoanCard loan={loan} people={`From ${loan.ownerName}`} error={error}>
      {canCancel && (
        <ConfirmButton
          label="Cancel request"
          question="Cancel it?"
          disabled={busy}
          onConfirm={() => void submit(() => cancel({ loanId: loan._id }))}
        />
      )}
    </LoanCard>
  );
}
