import type { Doc } from "@/convex/_generated/dataModel";

type Category = Doc<"tools">["category"];

/** One silhouette per category, drawn on a 48 by 48 grid. */
const SHAPES: Record<Category, { body: string; detail: string }> = {
  "power-tools": {
    body: "M7 13a3 3 0 0 1 3-3h18a4 4 0 0 1 4 4v1h4v2h7v2h-7v2h-4v1a4 4 0 0 1-4 4h-5l2 8h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h1l-2-8h-3a3 3 0 0 1-3-3z",
    detail: "M11 15h8M11 18.5h8",
  },
  "hand-tools": {
    body: "M12 7h17c5 0 8 3 9 8h-7l-4-2v3h-3v23a2.5 2.5 0 0 1-2.5 2.5h-1A2.5 2.5 0 0 1 18 39V16h-6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z",
    detail: "M21 25v11",
  },
  garden: {
    body: "M21 5h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1v4c6 1 9 5 9 10 0 4-5 8-11 11-6-3-11-7-11-11 0-5 3-9 9-10v-4h-1a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
    detail: "M24 28v10",
  },
  kitchen: {
    body: "M21 8h6v4c5 .6 9 2.6 10 6h5a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-4v10a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6V25H6a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h5c1-3.4 5-5.4 10-6z",
    detail: "M15 21.5h18",
  },
  camping: {
    body: "M22.3 8.6a2 2 0 0 1 3.4 0l17.6 30a2 2 0 0 1-1.7 3H6.4a2 2 0 0 1-1.7-3z",
    detail: "M24 22v19M24 24l9 17M24 24l-9 17",
  },
  other: {
    body: "M18 8h12a4 4 0 0 1 4 4v4h6a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V19a3 3 0 0 1 3-3h6v-4a4 4 0 0 1 4-4zm0 4v4h12v-4z",
    detail: "M5.5 26h14M28.5 26h14M20 23.5h8v5h-8z",
  },
};

/**
 * A tool, or the painted outline a workshop leaves where a tool belongs.
 * Renders SVG paths only, so it can sit inside a larger drawing.
 */
export function ToolPaths({
  category,
  missing = false,
}: {
  category: Category;
  missing?: boolean;
}) {
  const { body, detail } = SHAPES[category];
  if (missing) {
    return (
      <path
        d={body}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="3 3"
        strokeLinejoin="round"
      />
    );
  }
  return (
    <>
      <path d={body} fill="currentColor" fillRule="evenodd" />
      <path
        d={detail}
        fill="none"
        stroke="var(--tool-detail, #fff)"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}

export function ToolShape({
  category,
  missing,
  className,
}: {
  category: Category;
  missing?: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className}>
      <g className="hanging">
        <ToolPaths category={category} missing={missing} />
      </g>
    </svg>
  );
}
