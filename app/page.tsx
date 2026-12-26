"use client";

import { SignInButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import Link from "next/link";
import { List } from "@/components/ui";
import { api } from "@/convex/_generated/api";
import { useToday } from "@/lib/hooks";
import { CATEGORIES } from "@/lib/labels";

export default function Home() {
  const { isAuthenticated } = useConvexAuth();
  const tools = useQuery(api.tools.listPublic, { today: useToday() });

  return (
    <main className="mx-auto max-w-4xl px-4 pb-16">
      <header className="py-5 text-lg font-bold text-pine">LendLoop</header>

      <section className="grid gap-6 py-12 sm:py-20">
        <h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
          Borrow what you need. Lend what you don&apos;t.
        </h1>
        <p className="max-w-lg text-lg text-muted">
          A tool board for your neighbourhood. Ask for the dates you need, and
          we remind everyone when it is time to give things back.
        </p>
        <div>
          {isAuthenticated ? (
            <Link href="/browse" className="button button-primary min-h-12 px-6">
              Go to the board
            </Link>
          ) : (
            <SignInButton mode="modal" forceRedirectUrl="/browse">
              <button className="button button-primary min-h-12 px-6">
                Sign in to lend or borrow
              </button>
            </SignInButton>
          )}
        </div>
      </section>

      <section aria-labelledby="available">
        <h2 id="available" className="mb-3 text-lg font-bold">
          Available today
        </h2>
        <List
          items={tools?.map((tool, index) => ({ ...tool, index }))}
          empty="Nothing is available right now. Sign in to list the first tool."
          className="panel divide-y divide-line"
        >
          {(tool) => (
            <li
              key={tool.index}
              className="flex items-baseline justify-between gap-4 px-4 py-3"
            >
              <span className="font-semibold">{tool.name}</span>
              <span className="text-sm text-muted">
                {CATEGORIES[tool.category]}
              </span>
            </li>
          )}
        </List>
      </section>
    </main>
  );
}
