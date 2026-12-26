"use client";

import type { FunctionReturnType } from "convex/server";
import type { ReactNode } from "react";
import type { api } from "@/convex/_generated/api";
import { utcToday } from "@/convex/lib/dates";
import { useNow } from "@/lib/hooks";
import { describeActivity, formatRange } from "@/lib/labels";
import { ErrorText, Tag } from "./ui";

export type Loan = FunctionReturnType<typeof api.loans.myRequests>[number];

function LoanTag({ loan, today }: { loan: Loan; today: string }) {
  switch (loan.status) {
    case "pending":
      return <Tag tone="wait">Waiting for an answer</Tag>;
    case "approved":
      if (loan.endDate < today) return <Tag tone="bad">Overdue</Tag>;
      if (loan.startDate > today) return <Tag tone="good">Approved</Tag>;
      return <Tag tone="good">On loan</Tag>;
    case "declined":
      return <Tag tone="plain">Declined</Tag>;
    case "cancelled":
      return <Tag tone="plain">Cancelled</Tag>;
    case "returned":
      return <Tag tone="plain">Returned</Tag>;
  }
}

/** One loan with its dates, state, automation history and any actions. */
export function LoanCard({
  loan,
  people,
  error = null,
  children,
}: {
  loan: Loan;
  people: string;
  error?: string | null;
  children?: ReactNode;
}) {
  const now = useNow();
  return (
    <li className="panel grid gap-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-bold">{loan.toolName}</h2>
          <p className="text-sm text-muted">{people}</p>
        </div>
        <LoanTag loan={loan} today={utcToday(now)} />
      </div>
      <p className="text-lg font-semibold tabular-nums">
        {formatRange(loan.startDate, loan.endDate)}
      </p>
      {loan.activity.length > 0 && (
        <ul
          aria-label="Automation activity"
          className="grid gap-1 border-l-2 border-line pl-3 text-sm text-muted"
        >
          {loan.activity.map((item) => (
            <li
              key={item._id}
              className={item.status === "failed" ? "text-brick" : undefined}
            >
              {describeActivity(item, now)}
            </li>
          ))}
        </ul>
      )}
      <ErrorText>{error}</ErrorText>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </li>
  );
}
