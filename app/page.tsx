"use client";

import { SignInButton, useAuth } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { motion } from "motion/react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { ShadowBoard } from "@/components/shadow-board";
import { ToolShape } from "@/components/tool-shape";
import { Item, List } from "@/components/ui";
import { api } from "@/convex/_generated/api";
import { useToday } from "@/lib/hooks";
import { CATEGORIES } from "@/lib/labels";

const TAGLINE = ["Borrow what", "you need.", "Lend what", "you don’t."];

const STEPS = [
  {
    title: "List it",
    text: "Put up the tools you are happy to lend. Nothing leaves without your yes.",
  },
  {
    title: "Lend it",
    text: "Neighbours ask for the dates they need. You both see when it is due.",
  },
  {
    title: "Loop it back",
    text: "If a tool runs late, we remind the borrower every day until it is home.",
  },
];

export default function Home() {
  const tools = useQuery(api.tools.listPublic, { today: useToday() });

  return (
    <main>
      <section className="overflow-hidden bg-pine text-white">
        <div className="mx-auto max-w-6xl px-5 pb-14 sm:px-8 lg:pb-20">
          <header className="py-6">
            <Logo onDark />
          </header>
          <div className="grid items-center gap-10 pt-4 lg:grid-cols-[1fr_1.3fr] lg:gap-6 lg:pt-8">
            <div>
              <h1 className="font-display text-[clamp(3rem,8.5vw,5.25rem)] leading-[0.95] font-bold tracking-tight">
                {TAGLINE.map((line, index) => (
                  <span
                    key={line}
                    className="block overflow-hidden pb-[0.12em]"
                  >
                    <span
                      className={`line-up block ${index > 1 ? "text-tape" : ""}`}
                      style={{ animationDelay: `${index * 80}ms` }}
                    >
                      {line}
                    </span>
                  </span>
                ))}
              </h1>
              <p className="mt-5 max-w-md text-lg text-white/80">
                The tool board for your street. Ask for the days you need, and
                we make sure everything finds its way home.
              </p>
              <div className="mt-8">
                <EnterButton />
              </div>
            </div>
            <ShadowBoard />
          </div>
        </div>
      </section>

      <section
        aria-labelledby="available"
        className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24"
      >
        <h2
          id="available"
          className="mb-8 font-display text-3xl font-bold tracking-tight sm:text-4xl"
        >
          On the board today
        </h2>
        <List
          items={tools?.map((tool, index) => ({ ...tool, index }))}
          empty="The board is empty right now. Sign in and hang up the first tool."
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
        >
          {(tool) => (
            <Item
              key={`${tool.name}-${tool.index}`}
              className="panel swings overflow-hidden"
            >
              <div className="pegboard grid place-items-center bg-pine-tint py-7 text-pine">
                <ToolShape category={tool.category} className="size-20" />
              </div>
              <div className="p-4">
                <h3 className="font-semibold">{tool.name}</h3>
                <p className="text-sm text-muted">
                  {CATEGORIES[tool.category]}
                </p>
              </div>
            </Item>
          )}
        </List>
      </section>

      <section className="border-t border-line bg-card">
        <ol className="mx-auto grid max-w-6xl gap-12 px-5 py-16 sm:px-8 md:grid-cols-3 md:gap-8 lg:py-24">
          {STEPS.map((step, index) => (
            <li key={step.title} className="rises">
              <StepLoop turn={index} />
              <h2 className="mt-5 font-display text-2xl font-bold">
                {step.title}
              </h2>
              <p className="mt-2 max-w-xs text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-5 py-10 sm:px-8">
          <Logo onDark />
          <EnterButton />
        </div>
      </footer>
    </main>
  );
}

function EnterButton() {
  const { isSignedIn } = useAuth();
  const style = "button button-tape min-h-13 px-7 text-base";
  if (isSignedIn) {
    return (
      <Link href="/browse" className={style}>
        Go to the board
      </Link>
    );
  }
  return (
    <SignInButton mode="modal" forceRedirectUrl="/browse">
      <button className={style}>Sign in to lend or borrow</button>
    </SignInButton>
  );
}

/** The loop closes a third at a time, one third per step. */
function StepLoop({ turn }: { turn: number }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className="size-16 -rotate-90">
      <circle
        cx="32"
        cy="32"
        r="25"
        fill="none"
        stroke="var(--color-line)"
        strokeWidth="8"
      />
      <motion.circle
        cx="32"
        cy="32"
        r="25"
        fill="none"
        stroke={turn === 2 ? "var(--color-pine)" : "var(--color-tape)"}
        strokeWidth="8"
        strokeLinecap="round"
        initial={{ pathLength: turn / 3 }}
        whileInView={{ pathLength: (turn + 1) / 3 }}
        viewport={{ once: true, amount: 1 }}
        transition={{ delay: 0.25, duration: 0.9, ease: [0.4, 0, 0.2, 1] }}
      />
    </svg>
  );
}
