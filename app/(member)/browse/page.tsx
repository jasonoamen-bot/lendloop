"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { LoopRing } from "@/components/loop-ring";
import { ToolShape } from "@/components/tool-shape";
import {
  ConfirmButton,
  Dialog,
  ErrorText,
  Item,
  List,
  PageTitle,
  Tag,
} from "@/components/ui";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { daysInclusive } from "@/convex/lib/dates";
import { useLatest, useSubmit, useToday } from "@/lib/hooks";
import { CATEGORIES, CONDITIONS, countDays, formatDate } from "@/lib/labels";

type Tool = FunctionReturnType<typeof api.tools.list>[number];
type Filter = Doc<"tools">["category"] | undefined;

export default function Browse() {
  const today = useToday();
  const [category, setCategory] = useState<Filter>();
  const [asking, setAsking] = useState<Tool | null>(null);
  const me = useQuery(api.users.me);
  const tools = useLatest(useQuery(api.tools.list, { today, category }));

  return (
    <>
      <PageTitle title="The board" />
      <CategoryFilter value={category} onChange={setCategory} />
      <List
        items={tools}
        empty={
          category
            ? "Nothing in this category yet."
            : "The board is empty. Hang up your first tool under My listings."
        }
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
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
      <AnimatePresence>
        {asking && (
          <RequestForm
            key={asking._id}
            tool={asking}
            today={today}
            onClose={() => setAsking(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function CategoryFilter({
  value,
  onChange,
}: {
  value: Filter;
  onChange: (value: Filter) => void;
}) {
  const options: [Filter, string][] = [
    [undefined, "All"],
    ...(Object.entries(CATEGORIES) as [Filter, string][]),
  ];
  return (
    <div
      role="group"
      aria-label="Category"
      className="mb-6 flex flex-wrap gap-2"
    >
      {options.map(([option, label]) => {
        const active = option === value;
        return (
          <button
            key={label}
            aria-pressed={active}
            onClick={() => onChange(option)}
            className={`relative min-h-10 cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors ${
              active ? "text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {active && (
              <motion.span
                layoutId="category"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
                className="absolute inset-0 rounded-full bg-tape"
              />
            )}
            <span className="relative">{label}</span>
          </button>
        );
      })}
    </div>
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
  const out = availability.status === "on-loan";

  return (
    <Item className="panel swings flex flex-col overflow-hidden">
      <div
        className={`pegboard relative grid place-items-center py-8 text-pine transition-colors duration-500 ${out ? "bg-paper" : "bg-pine-tint"}`}
      >
        {/* A tool that is out leaves its outline on the board. */}
        <ToolShape category={tool.category} missing={out} className="size-20" />
        <span className="absolute top-3 right-3">
          {!out ? (
            <Tag tone="onBoard">Available</Tag>
          ) : availability.until < today ? (
            <Tag tone="bad">Overdue</Tag>
          ) : (
            <Tag tone="wait">Back {formatDate(availability.until)}</Tag>
          )}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h2 className="font-display text-xl leading-tight font-bold">
            {tool.name}
          </h2>
          <p className="text-sm text-muted">
            {CATEGORIES[tool.category]}. Condition:{" "}
            {CONDITIONS[tool.condition].toLowerCase()}
          </p>
        </div>
        {tool.description && <p className="text-sm">{tool.description}</p>}
        <p className="mt-auto flex flex-wrap items-center gap-2 pt-1 text-sm text-muted">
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
      </div>
    </Item>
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
  const [end, setEnd] = useState("");
  const [sent, setSent] = useState(false);
  const days = start && end >= start ? daysInclusive(start, end) : 0;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSent(
      await submit(() =>
        request({ toolId: tool._id, startDate: start, endDate: end }),
      ),
    );
  }

  if (sent) {
    return (
      <Dialog title="Request sent" onClose={onClose}>
        <div className="flex items-center gap-5">
          <LoopRing progress={1} color="pine" closed className="size-20" />
          <p>
            {tool.ownerName} will get a message. You can follow the answer under
            My requests.
          </p>
        </div>
        <div className="mt-6 flex justify-end gap-2">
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
            <input
              type="date"
              name="end"
              required
              min={start}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className="field"
            />
          </label>
        </div>
        <p aria-live="polite" className="font-normal text-muted">
          {days > 0
            ? `${countDays(days)}, both days included. The limit is 30.`
            : "Up to 30 days, both days included."}
        </p>
        <ErrorText>{error}</ErrorText>
        <div className="mt-1 flex justify-end gap-2">
          <button
            type="button"
            className="button button-quiet"
            onClick={onClose}
          >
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
