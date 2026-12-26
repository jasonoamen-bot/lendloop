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

const dates = { startDate: TODAY, endDate: "2026-06-12" };

test("signed out: only name and category are visible", async () => {
  const { t } = await neighbourhood();
  expect(await t.query(api.tools.listPublic, { today: TODAY })).toEqual([
    { name: drill.name, category: drill.category },
  ]);
});

test("signed out: every other function refuses", async () => {
  const { t, toolId } = await neighbourhood();
  const signIn = /sign in/i;
  await expect(t.query(api.tools.list, { today: TODAY })).rejects.toThrow(signIn);
  await expect(t.query(api.tools.mine, { today: TODAY })).rejects.toThrow(signIn);
  await expect(t.query(api.loans.myRequests, {})).rejects.toThrow(signIn);
  await expect(t.query(api.loans.incoming, {})).rejects.toThrow(signIn);
  await expect(t.mutation(api.tools.create, drill)).rejects.toThrow(signIn);
  await expect(t.mutation(api.tools.remove, { toolId })).rejects.toThrow(signIn);
  await expect(
    t.mutation(api.loans.request, { toolId, ...dates }),
  ).rejects.toThrow(signIn);
});

test("a user cannot use any admin function", async () => {
  const { t, lender } = await neighbourhood();
  const adminOnly = /only admins/i;
  const userId = await t.run(
    async (ctx) => (await ctx.db.query("users").first())!._id,
  );
  await expect(lender.query(api.users.listForAdmin, {})).rejects.toThrow(adminOnly);
  await expect(lender.query(api.loans.listForAdmin, {})).rejects.toThrow(adminOnly);
  await expect(lender.query(api.deliveries.problems, {})).rejects.toThrow(adminOnly);
  await expect(
    lender.mutation(api.users.setTrustedLender, { userId, trusted: true }),
  ).rejects.toThrow(adminOnly);
});

test("signing in again does not change a role", async () => {
  const { admin, borrower } = await neighbourhood();
  await admin.mutation(api.users.store, {});
  await borrower.mutation(api.users.store, {});
  expect((await admin.query(api.users.me, {}))?.role).toBe("admin");
  expect((await borrower.query(api.users.me, {}))?.role).toBe("user");
});

test("only the owner can edit a listing, not even an admin", async () => {
  const { lender, other, admin, toolId } = await neighbourhood();
  const edit = { toolId, ...drill, name: "Hammer drill" };
  await expect(other.mutation(api.tools.update, edit)).rejects.toThrow(/your own/);
  await expect(admin.mutation(api.tools.update, edit)).rejects.toThrow(/your own/);
  await lender.mutation(api.tools.update, edit);
  const [tool] = await lender.query(api.tools.mine, { today: TODAY });
  expect(tool.name).toBe("Hammer drill");
});

test("a listing can be removed by its owner or an admin only", async () => {
  const { lender, other, admin, toolId } = await neighbourhood();
  await expect(other.mutation(api.tools.remove, { toolId })).rejects.toThrow(
    /your own/,
  );
  await admin.mutation(api.tools.remove, { toolId });
  const second = await lender.mutation(api.tools.create, drill);
  await lender.mutation(api.tools.remove, { toolId: second });
  expect(await lender.query(api.tools.list, { today: TODAY })).toEqual([]);
});

test("only the owner can answer a request or mark it returned", async () => {
  const { lender, borrower, other, admin, toolId } = await neighbourhood();
  const loanId = await borrower.mutation(api.loans.request, { toolId, ...dates });
  for (const stranger of [borrower, other, admin]) {
    await expect(
      stranger.mutation(api.loans.approve, { loanId }),
    ).rejects.toThrow(/not found/);
    await expect(
      stranger.mutation(api.loans.decline, { loanId }),
    ).rejects.toThrow(/not found/);
  }
  await lender.mutation(api.loans.approve, { loanId });
  await expect(
    borrower.mutation(api.loans.markReturned, { loanId }),
  ).rejects.toThrow(/not found/);
  await lender.mutation(api.loans.markReturned, { loanId });
});

test("only the borrower can cancel", async () => {
  const { lender, borrower, other, toolId } = await neighbourhood();
  const loanId = await borrower.mutation(api.loans.request, { toolId, ...dates });
  await expect(lender.mutation(api.loans.cancel, { loanId })).rejects.toThrow();
  await expect(other.mutation(api.loans.cancel, { loanId })).rejects.toThrow();
  await borrower.mutation(api.loans.cancel, { loanId });
});

test("a loan is visible to its two parties and admins only", async () => {
  const { lender, borrower, other, admin, toolId } = await neighbourhood();
  await borrower.mutation(api.loans.request, { toolId, ...dates });
  expect(await borrower.query(api.loans.myRequests, {})).toHaveLength(1);
  expect(await lender.query(api.loans.incoming, {})).toHaveLength(1);
  expect(await admin.query(api.loans.listForAdmin, {})).toHaveLength(1);
  expect(await other.query(api.loans.myRequests, {})).toEqual([]);
  expect(await other.query(api.loans.incoming, {})).toEqual([]);
});

test("no screen ever receives an email address", async () => {
  const { lender, borrower, admin, toolId } = await neighbourhood();
  await borrower.mutation(api.loans.request, { toolId, ...dates });
  const seen = JSON.stringify([
    await borrower.query(api.tools.list, { today: TODAY }),
    await borrower.query(api.loans.myRequests, {}),
    await lender.query(api.loans.incoming, {}),
    await lender.query(api.users.me, {}),
    await admin.query(api.loans.listForAdmin, {}),
    await admin.query(api.users.listForAdmin, {}),
    await admin.query(api.deliveries.problems, {}),
  ]);
  expect(seen).toContain("Lena Example");
  expect(seen).not.toContain("@");
});

test("an admin can mark a lender as trusted", async () => {
  const { borrower, admin } = await neighbourhood();
  const lena = (await admin.query(api.users.listForAdmin, {})).find(
    (u) => u.name === "Lena Example",
  )!;
  await admin.mutation(api.users.setTrustedLender, {
    userId: lena._id,
    trusted: true,
  });
  const [tool] = await borrower.query(api.tools.list, { today: TODAY });
  expect(tool.trustedLender).toBe(true);
});
