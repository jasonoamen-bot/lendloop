"use client";

import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import type { FormEvent } from "react";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { useSubmit } from "@/lib/hooks";
import { CATEGORIES, CONDITIONS } from "@/lib/labels";
import { Dialog, ErrorText } from "./ui";

type Tool = FunctionReturnType<typeof api.tools.mine>[number];

/** Adds a listing, or edits one when `tool` is given. */
export function ToolForm({
  tool,
  onClose,
}: {
  tool?: Tool;
  onClose: () => void;
}) {
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const { busy, error, submit } = useSubmit();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = {
      name: String(form.get("name")),
      category: form.get("category") as Doc<"tools">["category"],
      condition: form.get("condition") as Doc<"tools">["condition"],
      description: String(form.get("description")),
    };
    const saved = await submit(() =>
      tool ? update({ toolId: tool._id, ...input }) : create(input),
    );
    if (saved) onClose();
  }

  return (
    <Dialog title={tool ? "Edit listing" : "List a tool"} onClose={onClose}>
      <form onSubmit={onSubmit} className="grid gap-4 text-sm font-semibold">
        <label>
          Name
          <input
            name="name"
            required
            minLength={2}
            maxLength={60}
            defaultValue={tool?.name}
            className="field"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            Category
            <select
              name="category"
              defaultValue={tool?.category}
              className="field"
            >
              {Object.entries(CATEGORIES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Condition
            <select
              name="condition"
              defaultValue={tool?.condition ?? "good"}
              className="field"
            >
              {Object.entries(CONDITIONS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Description
          <textarea
            name="description"
            rows={3}
            maxLength={300}
            defaultValue={tool?.description}
            className="field"
          />
        </label>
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
            {tool ? "Save changes" : "List tool"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
