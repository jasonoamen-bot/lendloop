"use client";

import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { ErrorText } from "@/components/ui";
import { api } from "@/convex/_generated/api";
import { useSubmit } from "@/lib/hooks";

const LINKS = [
  ["/browse", "Browse"],
  ["/listings", "My listings"],
  ["/requests", "My requests"],
  ["/incoming", "Incoming requests"],
] as const;

export default function MemberLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isAuthenticated } = useConvexAuth();
  const store = useMutation(api.users.store);
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const { error, submit } = useSubmit();

  // Pages only render once the user's row exists, so none of them has to
  // handle the moment between signing in and being known to Convex.
  useEffect(() => {
    if (isAuthenticated) void submit(() => store({}));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, store]);

  const links = me?.role === "admin" ? [...LINKS, ["/admin", "Admin"]] : LINKS;

  return (
    <div className="mx-auto max-w-4xl px-4 pb-16">
      <header className="flex items-center justify-between py-4">
        <Link href="/" className="text-lg font-bold text-pine">
          LendLoop
        </Link>
        <UserButton />
      </header>
      <nav
        aria-label="Main"
        className="mb-8 flex flex-wrap gap-x-5 border-b border-line text-sm font-semibold"
      >
        {links.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className="-mb-px border-b-2 border-transparent py-3 text-muted hover:text-ink aria-[current=page]:border-pine aria-[current=page]:text-ink"
          >
            {label}
          </Link>
        ))}
      </nav>
      <main>
        <ErrorText>{error}</ErrorText>
        {me ? children : !error && <p className="text-muted">Loading</p>}
      </main>
    </div>
  );
}
