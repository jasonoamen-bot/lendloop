import type { Doc } from "@/convex/_generated/dataModel";

export const CATEGORIES: Record<Doc<"tools">["category"], string> = {
  "power-tools": "Power tools",
  "hand-tools": "Hand tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  other: "Other",
};

export const CONDITIONS: Record<Doc<"tools">["condition"], string> = {
  "like-new": "Like new",
  good: "Good",
  worn: "Worn but works",
};

type Kind = Doc<"deliveries">["kind"];
type Status = Doc<"deliveries">["status"];

const MESSAGES: Record<Kind, string> = {
  requested: "Request notice",
  approved: "Approval notice",
  declined: "Decline notice",
  cancelled: "Cancellation notice",
  returned: "Return notice",
  overdue: "Reminder",
};

const STATES: Record<Status, string> = {
  queued: "waiting to send",
  sending: "being sent",
  sent: "sent",
  failed: "not delivered",
};

export const messageName = (kind: Kind) => MESSAGES[kind];

/** "Reminder sent to borrower 2 days ago" */
export function describeActivity(
  item: { kind: Kind; status: Status; to: string; at: number },
  now: number,
): string {
  const message = `${MESSAGES[item.kind]} ${STATES[item.status]}`;
  if (item.status !== "sent") return message;
  return `${message} to ${item.to} ${timeAgo(item.at, now)}`;
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function timeAgo(then: number, now: number): string {
  const minutes = Math.round((then - now) / 60_000);
  if (minutes > -1) return "just now";
  if (minutes > -60) return relative.format(minutes, "minute");
  if (minutes > -60 * 24)
    return relative.format(Math.round(minutes / 60), "hour");
  return relative.format(Math.round(minutes / (60 * 24)), "day");
}

const short = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export const countDays = (days: number) =>
  days === 1 ? "1 day" : `${days} days`;

export const formatDate = (date: string) => short.format(Date.parse(date));

export const formatRange = (start: string, end: string) =>
  start === end
    ? formatDate(start)
    : `${formatDate(start)} to ${formatDate(end)}`;
