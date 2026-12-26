"use client";

import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { useSubmit } from "@/lib/hooks";
import { BoardIcon, InboxIcon, OutIcon, ShieldIcon, TagIcon } from "./icons";
import { Logo } from "./logo";
import { ErrorText } from "./ui";

const LINKS = [
  { href: "/browse", label: "Browse", short: "Browse", Icon: BoardIcon },
  { href: "/listings", label: "My listings", short: "Listings", Icon: TagIcon },
  { href: "/requests", label: "My requests", short: "Requests", Icon: OutIcon },
  {
    href: "/incoming",
    label: "Incoming requests",
    short: "Incoming",
    Icon: InboxIcon,
  },
];

const ADMIN = {
  href: "/admin",
  label: "Admin",
  short: "Admin",
  Icon: ShieldIcon,
};

export function MemberShell({ children }: { children: ReactNode }) {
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

  const links = me?.role === "admin" ? [...LINKS, ADMIN] : LINKS;

  return (
    <div className="mx-auto max-w-5xl px-4 pb-32 sm:px-6 sm:pb-20">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 py-5 sm:mb-8 lg:mb-10">
        <Link href="/" className="rounded-lg">
          <Logo />
        </Link>
        {/* Along the top on wide screens, within thumb's reach on phones. */}
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-card px-1 pb-[env(safe-area-inset-bottom)] sm:static sm:order-last sm:gap-1 sm:rounded-full sm:border sm:p-1 lg:order-none"
        >
          {links.map(({ href, label, short, Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[0.6875rem] font-semibold transition-colors sm:min-h-10 sm:flex-none sm:flex-row sm:gap-2 sm:rounded-full sm:px-4 sm:text-sm ${
                  active
                    ? "text-pine sm:text-white"
                    : "text-muted hover:text-ink"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="active-page"
                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                    className="absolute inset-x-3 top-0 h-1 rounded-full bg-pine sm:inset-0 sm:h-auto"
                  />
                )}
                <Icon className="relative size-5 sm:hidden" />
                <span className="relative sm:hidden">{short}</span>
                <span className="relative hidden sm:inline">{label}</span>
                {href === "/incoming" && me && <WaitingCount />}
              </Link>
            );
          })}
        </nav>
        <UserButton />
      </header>
      <motion.main
        key={pathname}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="mt-4 sm:mt-0"
      >
        <ErrorText>{error}</ErrorText>
        {me
          ? children
          : !error && (
              <div
                role="status"
                className="h-40 animate-pulse rounded-2xl bg-line/50"
              >
                <span className="sr-only">Loading</span>
              </div>
            )}
      </motion.main>
    </div>
  );
}

/**
 * Requests waiting for an answer. A component of its own so that it goes away
 * with the pages on sign-out, before Convex drops the session.
 */
function WaitingCount() {
  const incoming = useQuery(api.loans.incoming);
  const waiting = incoming?.filter((loan) => loan.status === "pending").length;
  if (!waiting) return null;
  return (
    <motion.span
      key={waiting}
      initial={{ scale: 0.4 }}
      animate={{ scale: 1 }}
      className="absolute top-2 left-[calc(50%+0.4rem)] grid h-5 min-w-5 place-items-center rounded-full bg-tape px-1 text-xs font-bold text-ink sm:relative sm:top-auto sm:left-auto"
    >
      {waiting}
      <span className="sr-only"> waiting</span>
    </motion.span>
  );
}
