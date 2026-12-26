"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

/**
 * A loan as a loop. It fills up while the tool is out, and closes with a tick
 * when the tool is back. Decorative: the same facts are always in the text.
 */
export function LoopRing({
  progress,
  color,
  waiting = false,
  closed = false,
  className = "size-16",
  children,
}: {
  /** From 0 to 1. */
  progress: number;
  color: "pine" | "tape" | "brick";
  waiting?: boolean;
  closed?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <span
      aria-hidden
      className={`relative grid shrink-0 place-items-center ${className}`}
    >
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90">
        <circle
          cx="32"
          cy="32"
          r="27"
          fill="none"
          stroke="var(--color-line)"
          strokeWidth="6"
          strokeDasharray={waiting ? "2 10" : undefined}
          strokeLinecap="round"
        />
        {progress > 0 && (
          <motion.circle
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke={`var(--color-${color})`}
            strokeWidth="6"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: progress }}
            transition={{ duration: 0.9, ease: [0.4, 0, 0.2, 1] }}
          />
        )}
      </svg>
      {closed ? (
        <svg viewBox="0 0 24 24" className="relative size-[45%]">
          <motion.path
            d="M5 12.5 10 17.5 19 7.5"
            fill="none"
            stroke={`var(--color-${color})`}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ delay: 0.6, duration: 0.35 }}
          />
        </svg>
      ) : (
        <span className="relative font-display text-xl font-bold tabular-nums">
          {children}
        </span>
      )}
    </span>
  );
}
