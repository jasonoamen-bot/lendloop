import { auth } from "@clerk/nextjs/server";
import type { ReactNode } from "react";
import { MemberShell } from "@/components/member-shell";

/**
 * Sends signed-out visitors to sign in. This is for convenience only: the
 * pages hold no data themselves, and Convex checks every call.
 */
export default async function MemberLayout({
  children,
}: {
  children: ReactNode;
}) {
  await auth.protect();
  return <MemberShell>{children}</MemberShell>;
}
