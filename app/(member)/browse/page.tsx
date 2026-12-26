"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  ConfirmButton,
  Dialog,
  ErrorText,
  List,
  PageTitle,
  Tag,
} from "@/components/ui";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { useSubmit, useToday } from "@/lib/hooks";
import { CATEGORIES, CONDITIONS, formatDate } from "@/lib/labels";

type Tool = FunctionReturnType<typeof api.tools.list>[number];

export default function Browse() {
  const today = useToday();
  const [category, setCategory] = useState<Doc<"tools">["category"] | "">("");
  const [asking, setAsking] = useState<Tool | null>(null);
  const me = useQuery(api.users.me);
  const tools = useQuery(api.tools.list, {
    today,
    category: category || undefined,
  });

  return (
    <>
      <PageTitle title="Browse tools">
        <label className="text-sm font-semibold">
          <span className="sr-only">Category</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as typeof category)}
            className="field mt-0"
          >
            <option value="">All categories</option>
            {Object.entries(CATEGORIES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </PageTitle>
      <List
        items={tools}
        empty={
          category
            ? "Nothing in this category yet."
            : "No tools listed yet. Add yours under My listings."
        }
        className="grid gap-3 sm:grid-cols-2"
      >
        {(tool) => (
          <ToolCard
            key={tool._id}
            tool={tool}
            today={today}
            isAdmin={me?.role === "admin"}
            onAsk={() => setAsking(tool)}
          />
        )}
      </List>
      {asking && (
        <RequestForm tool={asking} today={today} onClose={() => setAsking(null)} />
      )}
    </>
  );
}

function ToolCard({
  tool,
  today,
  isAdmin,
  onAsk,
}: {
  tool: Tool;
  today: string;
  isAdmin: boolean;
  onAsk: () => void;
}) {
  const remove = useMutation(api.tools.remove);
  const { busy, error, submit } = useSubmit();
  const { availability } = tool;

  return (
    <li className="panel flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-bold">{tool.name}</h2>
        {availability.status === "available" ? (
          <Tag tone="good">Available</Tag>
        ) : availability.until < today ? (
          <Tag tone="bad">Overdue</Tag>
        ) : (
          <Tag tone="wait">On loan until {formatDate(availability.until)}</Tag>
        )}
      </div>
      <p className="text-sm text-muted">
        {CATEGORIES[tool.category]}. Condition:{" "}
        {CONDITIONS[tool.condition].toLowerCase()}
      </p>
      {tool.description && <p className="text-sm">{tool.description}</p>}
      <p className="mt-auto flex flex-wrap items-center gap-2 text-sm text-muted">
        {tool.isMine ? "Listed by you" : `From ${tool.ownerName}`}
        {tool.trustedLender && <Tag tone="good">Trusted Lender</Tag>}
      </p>
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-2">
        {tool.isMine ? (
          <Link href="/listings" className="button button-quiet">
            Manage
          </Link>
        ) : (
          <button className="button button-primary" onClick={onAsk}>
            Request to borrow
          </button>
        )}
        {isAdmin && !tool.isMine && (
          <ConfirmButton
            label="Remove listing"
            question="Remove for everyone?"
            disabled={busy}
            onConfirm={() => void submit(() => remove({ toolId: tool._id }))}
          />
        )}
      </div>
    </li>
  );
}

function RequestForm({
  tool,
  today,
  onClose,
}: {
  tool: Tool;
  today: string;
  onClose: () => void;
}) {
  const request = useMutation(api.loans.request);
  const { busy, error, submit } = useSubmit();
  const [start, setStart] = useState(today);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSent(
      await submit(() =>
        request({
          toolId: tool._id,
          startDate: start,
          endDate: String(form.get("end")),
        }),
      ),
    );
  }

  if (sent) {
    return (
      <Dialog title="Request sent" onClose={onClose}>
        <p className="mb-5 text-sm">
          {tool.ownerName} will get a message. You can follow the answer under
          My requests.
        </p>
        <div className="flex justify-end gap-2">
          <Link href="/requests" className="button button-quiet">
            My requests
          </Link>
          <button className="button button-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={`Borrow: ${tool.name}`} onClose={onClose}>
      <form onSubmit={onSubmit} className="grid gap-4 text-sm font-semibold">
        <div className="grid grid-cols-2 gap-3">
          <label>
            From
            <input
              type="date"
              required
              min={today}
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="field"
            />
          </label>
          <label>
            Until
            <input type="date" name="end" required min={start} className="field" />
          </label>
        </div>
        <p className="font-normal text-muted">Up to 30 days, both days included.</p>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <button type="button" className="button button-quiet" onClick={onClose}>
            Close
          </button>
          <button className="button button-primary" disabled={busy}>
            Send request
          </button>
        </div>
      </form>
    </Dialog>
  );
}
