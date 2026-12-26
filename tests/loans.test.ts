import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { drill, neighbourhood, NOON, TODAY } from "./setup";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOON);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test.each([
  ["a past start", "2026-06-09", "2026-06-12", /in the past/],
  ["an end before the start", "2026-06-12", "2026-06-11", /before the start/],
  ["more than 30 days", "2026-06-10", "2026-07-10", /30 days/],
  ["a date that does not exist", "2026-06-31", "2026-07-01", /valid date/],
  ["text that is not a date", "tomorrow", "2026-07-01", /valid date/],
])("a request with %s is refused", async (_, startDate, endDate, message) => {
  const { borrower, toolId } = await neighbourhood();
  await expect(
    borrower.mutation(api.loans.request, { toolId, startDate, endDate }),
  ).rejects.toThrow(message);
});

test("a 30 day loan and a one day loan are both allowed", async () => {
  const { borrower, other, toolId } = await neighbourhood();
  await borrower.mutation(api.loans.request, {
    toolId,
    startDate: TODAY,
    endDate: "2026-07-09",
  });
  await other.mutation(api.loans.request, {
    toolId,
    startDate: TODAY,
    endDate: TODAY,
  });
});

test("you cannot borrow your own tool or ask twice", async () => {
  const { lender, borrower, toolId } = await neighbourhood();
  const ask = { toolId, startDate: TODAY, endDate: TODAY };
  await expect(lender.mutation(api.loans.request, ask)).rejects.toThrow(/own tool/);
  await borrower.mutation(api.loans.request, ask);
  await expect(borrower.mutation(api.loans.request, ask)).rejects.toThrow(/already/);
});

test("two overlapping requests cannot both be approved", async () => {
  const { lender, borrower, other, toolId } = await neighbourhood();
  const first = await borrower.mutation(api.loans.request, {
    toolId,
    startDate: TODAY,
    endDate: "2026-06-12",
  });
  const second = await other.mutation(api.loans.request, {
    toolId,
    startDate: "2026-06-12", // Shares one day with the first.
    endDate: "2026-06-14",
  });
  await lender.mutation(api.loans.approve, { loanId: first });
  await expect(
    lender.mutation(api.loans.approve, { loanId: second }),
  ).rejects.toThrow(/already lent/);
});

test("a request is answered once", async () => {
  const { lender, borrower, toolId } = await neighbourhood();
  const loanId = await borrower.mutation(api.loans.request, {
    toolId,
    startDate: TODAY,
    endDate: TODAY,
  });
  await lender.mutation(api.loans.decline, { loanId });
  await expect(lender.mutation(api.loans.approve, { loanId })).rejects.toThrow(
    /already been answered/,
  );
});

test("a tool shows as on loan until it is marked returned, even overdue", async () => {
  const { lender, borrower, other, toolId } = await neighbourhood();
  const loanId = await borrower.mutation(api.loans.request, {
    toolId,
    startDate: TODAY,
    endDate: "2026-06-11",
  });
  await lender.mutation(api.loans.approve, { loanId });

  const later = "2026-06-20";
  vi.setSystemTime(Date.parse(`${later}T12:00:00Z`));
  const [tool] = await other.query(api.tools.list, { today: later });
  expect(tool.availability).toEqual({ status: "on-loan", until: "2026-06-11" });
  expect(await other.query(api.tools.listPublic, { today: later })).toEqual([]);
  await expect(
    other.mutation(api.loans.request, { toolId, startDate: later, endDate: later }),
  ).rejects.toThrow(/already lent/);

  await lender.mutation(api.loans.markReturned, { loanId });
  expect(await other.query(api.tools.listPublic, { today: later })).toHaveLength(1);
});

test("a loan can be cancelled before it starts but not after", async () => {
  const { lender, borrower, toolId } = await neighbourhood();
  const loanId = await borrower.mutation(api.loans.request, {
    toolId,
    startDate: "2026-06-15",
    endDate: "2026-06-16",
  });
  await lender.mutation(api.loans.approve, { loanId });
  vi.setSystemTime(Date.parse("2026-06-15T12:00:00Z"));
  await expect(borrower.mutation(api.loans.cancel, { loanId })).rejects.toThrow(
    /no longer/,
  );
  vi.setSystemTime(Date.parse("2026-06-14T12:00:00Z"));
  await borrower.mutation(api.loans.cancel, { loanId });
});

test("an owner cannot remove a promised tool, an admin can", async () => {
  const { lender, borrower, admin, toolId } = await neighbourhood();
  const loanId = await borrower.mutation(api.loans.request, {
    toolId,
    startDate: "2026-06-15",
    endDate: "2026-06-16",
  });
  await lender.mutation(api.loans.approve, { loanId });
  await expect(lender.mutation(api.tools.remove, { toolId })).rejects.toThrow(
    /promised or on loan/,
  );
  await admin.mutation(api.tools.remove, { toolId });
  const [loan] = await borrower.query(api.loans.myRequests, {});
  expect(loan).toMatchObject({ status: "declined", toolName: drill.name });
});

test("listings are filtered by category", async () => {
  const { lender, borrower } = await neighbourhood();
  await lender.mutation(api.tools.create, {
    ...drill,
    name: "Tent",
    category: "camping",
  });
  const camping = await borrower.query(api.tools.list, {
    today: TODAY,
    category: "camping",
  });
  expect(camping.map((tool) => tool.name)).toEqual(["Tent"]);
});
