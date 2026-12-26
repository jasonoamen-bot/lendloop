"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { ToolForm } from "@/components/tool-form";
import { ConfirmButton, ErrorText, List, PageTitle, Tag } from "@/components/ui";
import { api } from "@/convex/_generated/api";
import { useSubmit, useToday } from "@/lib/hooks";
import { CATEGORIES, CONDITIONS, formatDate } from "@/lib/labels";

type Tool = FunctionReturnType<typeof api.tools.mine>[number];

export default function Listings() {
  const tools = useQuery(api.tools.mine, { today: useToday() });
  const [form, setForm] = useState<"closed" | "new" | Tool>("closed");

  return (
    <>
      <PageTitle title="My listings">
        <button className="button button-primary" onClick={() => setForm("new")}>
          List a tool
        </button>
      </PageTitle>
      <List items={tools} empty="You have not listed anything yet.">
        {(tool) => (
          <Listing key={tool._id} tool={tool} onEdit={() => setForm(tool)} />
        )}
      </List>
      {form !== "closed" && (
        <ToolForm
          tool={form === "new" ? undefined : form}
          onClose={() => setForm("closed")}
        />
      )}
    </>
  );
}

function Listing({ tool, onEdit }: { tool: Tool; onEdit: () => void }) {
  const remove = useMutation(api.tools.remove);
  const { busy, error, submit } = useSubmit();
  return (
    <li className="panel grid gap-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-bold">{tool.name}</h2>
          <p className="text-sm text-muted">
            {CATEGORIES[tool.category]}. Condition:{" "}
            {CONDITIONS[tool.condition].toLowerCase()}
          </p>
        </div>
        {tool.onLoanUntil ? (
          <Tag tone="wait">On loan, due {formatDate(tool.onLoanUntil)}</Tag>
        ) : (
          <Tag tone="good">Available</Tag>
        )}
      </div>
      {tool.description && <p className="text-sm">{tool.description}</p>}
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-2">
        <button className="button button-quiet" onClick={onEdit}>
          Edit
        </button>
        <ConfirmButton
          label="Remove"
          question="Remove this listing?"
          disabled={busy}
          onConfirm={() => void submit(() => remove({ toolId: tool._id }))}
        />
      </div>
    </li>
  );
}
