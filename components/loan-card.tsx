"use client";

import type { FunctionReturnType } from "convex/server";
import { AnimatePresence, motion } from "motion/react";
import type { ComponentProps, ReactNode } from "react";
import type { api } from "@/convex/_generated/api";
import { daysInclusive, utcToday } from "@/convex/lib/dates";
import { useNow } from "@/lib/hooks";
import { countDays, describeActivity, formatRange } from "@/lib/labels";
import { LoopRing } from "./loop-ring";
import { ErrorText, Item, Tag, type Tone } from "./ui";

export type Loan = FunctionReturnType<typeof api.loans.myRequests>[number];

type Stage = {
  label: string;
  tone: Tone;
  ring: ComponentProps<typeof LoopRing>;
};

/** Where a loan is on its loop, in words and as a ring. */
function stageOf(loan: Loan, today: string): Stage {
  const { startDate, endDate } = loan;
  const daysBetween = (from: string, to: string) => daysInclusive(from, to) - 1;

  switch (loan.status) {
    case "pending":
      return {
        label: "Waiting for an answer",
        tone: "wait",
        ring: { progress: 0, color: "tape", waiting: true },
      };
    case "declined":
    case "cancelled":
      return {
        label: loan.status === "declined" ? "Declined" : "Cancelled",
        tone: "plain",
        ring: { progress: 0, color: "tape" },
      };
    case "returned":
      return {
        label: "Returned",
        tone: "good",
        ring: { progress: 1, color: "pine", closed: true },
      };
    case "approved": {
      if (startDate > today) {
        const days = daysBetween(today, startDate);
        return {
          label: `Approved, starts in ${countDays(days)}`,
          tone: "good",
          ring: { progress: 0, color: "tape", children: days },
        };
      }
      if (endDate < today) {
        const days = daysBetween(endDate, today);
        return {
          label: `Overdue by ${countDays(days)}`,
          tone: "bad",
          ring: { progress: 1, color: "brick", children: `+${days}` },
        };
      }
      const left = daysBetween(today, endDate);
      return {
        label:
          left === 0 ? "Due back today" : `On loan, ${countDays(left)} left`,
        tone: "wait",
        ring: {
          progress:
            daysInclusive(startDate, today) / daysInclusive(startDate, endDate),
          color: "tape",
          children: left,
        },
      };
    }
  }
}

/** One loan with its dates, stage, automation history and any actions. */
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
  const stage = stageOf(loan, utcToday(now));
  return (
    <Item className="panel flex gap-4 p-4 sm:gap-6 sm:p-6">
      {/* The key replays the drawing when the loan moves to a new stage. */}
      <LoopRing
        key={loan.status}
        {...stage.ring}
        className="size-14 sm:size-20"
      />
      <div className="grid min-w-0 flex-1 gap-3">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div>
            <h2 className="font-display text-xl leading-tight font-bold">
              {loan.toolName}
            </h2>
            <p className="text-sm text-muted">{people}</p>
          </div>
          <Tag tone={stage.tone}>{stage.label}</Tag>
        </div>
        <p className="font-semibold tabular-nums">
          {formatRange(loan.startDate, loan.endDate)}
        </p>
        {loan.activity.length > 0 && (
          <ul
            aria-label="Automation activity"
            className="grid gap-1.5 text-sm text-muted"
          >
            <AnimatePresence initial={false}>
              {loan.activity.map((item) => (
                <motion.li
                  key={item._id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className={`flex items-baseline gap-2.5 ${item.status === "failed" ? "text-brick" : ""}`}
                >
                  <span
                    aria-hidden
                    className={`size-2 shrink-0 rounded-full border-2 transition-colors duration-500 ${
                      item.status === "failed"
                        ? "border-brick"
                        : item.status === "sent"
                          ? "border-pine bg-pine"
                          : "border-muted"
                    }`}
                  />
                  {describeActivity(item, now)}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        <ErrorText>{error}</ErrorText>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
    </Item>
  );
}
