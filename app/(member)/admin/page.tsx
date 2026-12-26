"use client";

import { useMutation, useQuery } from "convex/react";
import type { ReactNode } from "react";
import { LoanCard } from "@/components/loan-card";
import { ErrorText, Item, List, PageTitle, Tag } from "@/components/ui";
import { api } from "@/convex/_generated/api";
import { useNow, useSubmit } from "@/lib/hooks";
import { messageName, timeAgo } from "@/lib/labels";

/** Convex refuses these queries to anyone else. This only avoids asking. */
export default function AdminPage() {
  const me = useQuery(api.users.me);
  if (me?.role !== "admin") {
    return <p className="text-muted">This page is for admins.</p>;
  }
  return (
    <>
      <PageTitle title="Admin" />
      <div className="grid gap-14">
        <Problems />
        <Lenders />
        <AllLoans />
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-4 font-display text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Problems() {
  const now = useNow();
  const problems = useQuery(api.deliveries.problems);
  const retry = useMutation(api.deliveries.retry);
  const { busy, error, submit } = useSubmit();
  const row =
    "flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5";
  const divided = "panel divide-y divide-line";

  return (
    <Section title="Automation problems">
      <div className="grid gap-3">
        <List
          items={problems?.deliveries}
          empty="No failed messages."
          className={divided}
        >
          {(item) => (
            <Item key={item._id} className={row}>
              <div>
                <p className="font-semibold">
                  {messageName(item.kind)} not delivered
                </p>
                <p className="text-sm text-muted">
                  {item.error ?? "No reason given"}, {timeAgo(item.at, now)}
                </p>
              </div>
              {item.kind === "overdue" ? (
                <span className="text-sm text-muted">
                  Retried by the daily run
                </span>
              ) : (
                <button
                  className="button button-quiet"
                  disabled={busy}
                  onClick={() =>
                    void submit(() => retry({ deliveryId: item._id }))
                  }
                >
                  Try again
                </button>
              )}
            </Item>
          )}
        </List>
        <ErrorText>{error}</ErrorText>
        {problems && problems.workflows.length > 0 && (
          <List items={problems.workflows} empty="" className={divided}>
            {(item) => (
              <Item key={item._id} className="px-4 py-3 sm:px-5">
                <p className="font-semibold">{item.workflow} failed in n8n</p>
                <p className="text-sm text-muted">
                  {item.message}, {timeAgo(item.at, now)}
                </p>
              </Item>
            )}
          </List>
        )}
      </div>
    </Section>
  );
}

function Lenders() {
  const users = useQuery(api.users.listForAdmin);
  const setTrusted = useMutation(api.users.setTrustedLender);
  const { busy, error, submit } = useSubmit();
  return (
    <Section title="Neighbours">
      <List
        items={users}
        empty="Nobody has signed in yet."
        className="panel divide-y divide-line"
      >
        {(user) => (
          <Item
            key={user._id}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
          >
            <span className="flex flex-wrap items-center gap-2 font-semibold">
              {user.name}
              {user.role === "admin" && <Tag tone="plain">Admin</Tag>}
              {user.trustedLender && <Tag tone="good">Trusted Lender</Tag>}
            </span>
            <button
              className="button button-quiet"
              disabled={busy}
              onClick={() =>
                void submit(() =>
                  setTrusted({
                    userId: user._id,
                    trusted: !user.trustedLender,
                  }),
                )
              }
            >
              {user.trustedLender ? "Remove trusted mark" : "Mark as trusted"}
            </button>
          </Item>
        )}
      </List>
      <ErrorText>{error}</ErrorText>
    </Section>
  );
}

function AllLoans() {
  const loans = useQuery(api.loans.listForAdmin);
  return (
    <Section title="All loans">
      <List items={loans} empty="No loans yet.">
        {(loan) => (
          <LoanCard
            key={loan._id}
            loan={loan}
            people={`${loan.ownerName} lending to ${loan.borrowerName}`}
          />
        )}
      </List>
    </Section>
  );
}
