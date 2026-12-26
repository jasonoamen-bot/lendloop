"use client";

import { ConvexError } from "convex/values";
import { useEffect, useState } from "react";
import { utcToday } from "@/convex/lib/dates";

/** The current time, refreshed each minute so dates roll over on open pages. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export const useToday = () => utcToday(useNow());

/**
 * The latest loaded value. Changing a query's arguments gives `undefined`
 * until the answer arrives, and this keeps the old list on screen meanwhile.
 */
export function useLatest<T>(value: T | undefined): T | undefined {
  const [latest, setLatest] = useState(value);
  if (value !== undefined && value !== latest) setLatest(value);
  return value ?? latest;
}

/** Runs a mutation with a busy flag, and an error message fit to show. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(work: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (cause) {
      setError(
        cause instanceof ConvexError && typeof cause.data === "string"
          ? cause.data
          : "That did not work. Check your connection and try again.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, submit };
}
