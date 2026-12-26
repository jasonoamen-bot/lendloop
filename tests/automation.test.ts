import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { signedHeaders, verifySignature } from "../convex/lib/signing";
import { callAsN8n, neighbourhood, NOON, TODAY } from "./setup";

let webhook: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOON);
  webhook = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", webhook);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type World = Awaited<ReturnType<typeof neighbourhood>>;

async function borrow({ borrower, toolId }: World, endDate = "2026-06-12") {
  return await borrower.mutation(api.loans.request, {
    toolId,
    startDate: TODAY,
    endDate,
  });
}

const deliveries = ({ t }: World) =>
  t.run((ctx) => ctx.db.query("deliveries").collect());

/** Runs only what is due now, leaving later retries in the queue. */
async function runDue({ t }: World) {
  vi.advanceTimersByTime(1);
  await t.finishInProgressScheduledFunctions();
}

async function overdueWorld() {
  const world = await neighbourhood();
  const loanId = await borrow(world, "2026-06-11");
  await world.lender.mutation(api.loans.approve, { loanId });
  vi.setSystemTime(Date.parse("2026-06-15T09:00:00Z"));
  return { ...world, loanId };
}

// --- Signing ---------------------------------------------------------------

test("a signature is tied to its secret, body, endpoint and time", async () => {
  const secret = process.env.N8N_TO_CONVEX_SECRET!;
  const headers = new Headers(await signedHeaders(secret, "/a", "{}"));
  const check = (s: string, path: string, body: string, now?: number) =>
    verifySignature(s, path, body, headers, now);

  expect(await check(secret, "/a", "{}")).toBe(true);
  expect(await check("x".repeat(40), "/a", "{}")).toBe(false);
  expect(await check(secret, "/b", "{}")).toBe(false);
  expect(await check(secret, "/a", "{ }")).toBe(false);
  expect(await check(secret, "/a", "{}", NOON + 299_000)).toBe(true);
  expect(await check(secret, "/a", "{}", NOON + 301_000)).toBe(false);
  expect(await verifySignature(secret, "/a", "{}", new Headers())).toBe(false);
});

test("an empty secret is an error, not a valid signature", async () => {
  await expect(signedHeaders("", "/a", "{}")).rejects.toThrow(/secret/i);
});

test("unsigned calls and the other direction's secret are refused", async () => {
  const world = await neighbourhood();
  const paths = [
    "/n8n/deliveries/claim",
    "/n8n/overdue/claim",
    "/n8n/deliveries/report",
    "/n8n/failures",
  ];
  for (const path of paths) {
    const unsigned = await world.t.fetch(path, { method: "POST", body: "{}" });
    expect(unsigned.status).toBe(401);
    const wrong = await callAsN8n(
      world.t,
      path,
      { runId: "1" },
      process.env.CONVEX_TO_N8N_SECRET!,
    );
    expect(wrong.status).toBe(401);
  }
});

test("a signed but malformed body is a 400", async () => {
  const { t } = await neighbourhood();
  expect((await callAsN8n(t, "/n8n/overdue/claim", {})).status).toBe(400);
  expect((await callAsN8n(t, "/n8n/overdue/claim", null)).status).toBe(400);
});

// --- Request notifications -------------------------------------------------

test("the webhook carries an id, a valid signature and no personal data", async () => {
  const world = await neighbourhood();
  await borrow(world);
  await runDue(world);

  expect(webhook).toHaveBeenCalledTimes(1);
  const [url, init] = webhook.mock.calls[0];
  const [row] = await deliveries(world);
  expect(url).toBe(process.env.N8N_WEBHOOK_URL);
  expect(JSON.parse(init.body)).toEqual({ deliveryId: row._id });
  expect(
    await verifySignature(
      process.env.CONVEX_TO_N8N_SECRET!,
      "/lendloop/delivery",
      init.body,
      new Headers(init.headers),
    ),
  ).toBe(true);
});

test("each status change notifies the person who needs to know", async () => {
  const world = await neighbourhood();
  const loanId = await borrow(world);
  await world.lender.mutation(api.loans.approve, { loanId });
  await world.lender.mutation(api.loans.markReturned, { loanId });

  const sentTo = [];
  for (const row of await deliveries(world)) {
    const { body } = await callAsN8n(world.t, "/n8n/deliveries/claim", {
      deliveryId: row._id,
      runId: "1",
    });
    sentTo.push([body.jobs[0].kind, body.jobs[0].to]);
  }
  expect(sentTo).toEqual([
    ["requested", "lena@example.com"],
    ["approved", "bola@example.com"],
    ["returned", "bola@example.com"],
  ]);
});

test("a claim returns only the fields the message needs", async () => {
  const world = await neighbourhood();
  await borrow(world);
  const [row] = await deliveries(world);
  const { body } = await callAsN8n(world.t, "/n8n/deliveries/claim", {
    deliveryId: row._id,
    runId: "1",
  });
  expect(body.jobs).toEqual([
    {
      deliveryId: row._id,
      kind: "requested",
      to: "lena@example.com",
      firstName: "Lena",
      toolName: "Cordless drill",
      startDate: TODAY,
      endDate: "2026-06-12",
    },
  ]);
});

test("a replayed webhook gets nothing to send", async () => {
  const world = await neighbourhood();
  await borrow(world);
  const [row] = await deliveries(world);
  const claim = (runId: string) =>
    callAsN8n(world.t, "/n8n/deliveries/claim", { deliveryId: row._id, runId });
  const report = () =>
    callAsN8n(world.t, "/n8n/deliveries/report", {
      deliveryId: row._id,
      runId: "1",
      status: "sent",
    });

  expect((await claim("1")).body.jobs).toHaveLength(1);
  expect((await claim("1")).body.jobs).toHaveLength(1); // Same run, HTTP retry.
  expect((await claim("2")).body.jobs).toHaveLength(0); // Second run.

  expect((await report()).body.result).toBe("recorded");
  const sentAt = (await deliveries(world))[0].sentAt;
  vi.advanceTimersByTime(5000);
  expect((await report()).body.result).toBe("duplicate");
  expect((await deliveries(world))[0].sentAt).toBe(sentAt);
  expect((await claim("3")).body.jobs).toHaveLength(0);
});

test("if a workflow dies after claiming, another run takes over", async () => {
  const world = await neighbourhood();
  await borrow(world);
  const [row] = await deliveries(world);
  const claim = (runId: string) =>
    callAsN8n(world.t, "/n8n/deliveries/claim", { deliveryId: row._id, runId });
  await claim("1");
  vi.setSystemTime(NOON + 91_000);
  expect((await claim("2")).body.jobs).toHaveLength(1);

  // The first run waking up late cannot undo the second one's claim.
  const late = await callAsN8n(world.t, "/n8n/deliveries/report", {
    deliveryId: row._id,
    runId: "1",
    status: "failed",
  });
  expect(late.body.result).toBe("ignored");
});

test("while n8n is down it retries, then fails where an admin can see it", async () => {
  webhook.mockImplementation(async () => {
    throw new Error("connect ECONNREFUSED");
  });
  const world = await neighbourhood();
  await borrow(world);
  await world.t.finishAllScheduledFunctions(vi.runAllTimers);

  expect(webhook).toHaveBeenCalledTimes(5);
  const { deliveries: failed } = await world.admin.query(
    api.deliveries.problems,
    {},
  );
  expect(failed).toMatchObject([
    { kind: "requested", attempts: 5, error: "n8n could not be reached" },
  ]);

  await expect(
    world.lender.mutation(api.deliveries.retry, { deliveryId: failed[0]._id }),
  ).rejects.toThrow(/only admins/i);
  await world.admin.mutation(api.deliveries.retry, { deliveryId: failed[0]._id });
  await runDue(world);
  expect(webhook).toHaveBeenCalledTimes(6);
});

test("once reported as sent, the retries stop", async () => {
  const world = await neighbourhood();
  await borrow(world);
  await runDue(world);
  const [row] = await deliveries(world);
  await callAsN8n(world.t, "/n8n/deliveries/report", {
    deliveryId: row._id,
    runId: "1",
    status: "sent",
  });
  await world.t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(webhook).toHaveBeenCalledTimes(1);
});

// --- Overdue reminders -----------------------------------------------------

test("an overdue borrower gets one reminder a day", async () => {
  const world = await overdueWorld();
  const run = async (runId: string) => {
    const { body } = await callAsN8n(world.t, "/n8n/overdue/claim", { runId });
    for (const { deliveryId } of body.jobs) {
      await callAsN8n(world.t, "/n8n/deliveries/report", {
        deliveryId,
        runId,
        status: "sent",
      });
    }
    return body.jobs;
  };

  expect(await run("1")).toMatchObject([
    { kind: "overdue", to: "bola@example.com", endDate: "2026-06-11" },
  ]);
  expect(await run("2")).toEqual([]);
  vi.setSystemTime(Date.parse("2026-06-16T09:00:00Z"));
  expect(await run("3")).toHaveLength(1);
});

test("two runs at the same moment do not both send", async () => {
  const world = await overdueWorld();
  const [a, b] = await Promise.all([
    callAsN8n(world.t, "/n8n/overdue/claim", { runId: "1" }),
    callAsN8n(world.t, "/n8n/overdue/claim", { runId: "2" }),
  ]);
  expect(a.body.jobs.length + b.body.jobs.length).toBe(1);
});

test("a failed reminder can be picked up again the same day", async () => {
  const world = await overdueWorld();
  const first = await callAsN8n(world.t, "/n8n/overdue/claim", { runId: "1" });
  await callAsN8n(world.t, "/n8n/deliveries/report", {
    deliveryId: first.body.jobs[0].deliveryId,
    runId: "1",
    status: "failed",
    error: "Mailbox bola@example.com rejected",
  });
  const { deliveries: failed } = await world.admin.query(
    api.deliveries.problems,
    {},
  );
  expect(failed[0].error).toBe("Mailbox [email] rejected");
  const second = await callAsN8n(world.t, "/n8n/overdue/claim", { runId: "2" });
  expect(second.body.jobs).toHaveLength(1);
});

test("a reminder n8n claimed but never reported ends up as failed", async () => {
  const world = await overdueWorld();
  await callAsN8n(world.t, "/n8n/overdue/claim", { runId: "1" });
  vi.advanceTimersByTime(10 * 60_000 + 1);
  await world.t.finishInProgressScheduledFunctions();
  const { deliveries: failed } = await world.admin.query(
    api.deliveries.problems,
    {},
  );
  expect(failed.map((row) => [row.kind, row.error])).toContainEqual([
    "overdue",
    "n8n never reported back",
  ]);
});

test("due today and returned loans are not reminded", async () => {
  const world = await overdueWorld();
  vi.setSystemTime(Date.parse("2026-06-11T23:59:00Z"));
  const dueToday = await callAsN8n(world.t, "/n8n/overdue/claim", { runId: "1" });
  expect(dueToday.body.jobs).toEqual([]);

  vi.setSystemTime(Date.parse("2026-06-15T09:00:00Z"));
  await world.lender.mutation(api.loans.markReturned, { loanId: world.loanId });
  const back = await callAsN8n(world.t, "/n8n/overdue/claim", { runId: "2" });
  expect(back.body.jobs).toEqual([]);
});

test("a sent reminder shows up in the loan's activity", async () => {
  const world = await overdueWorld();
  const { body } = await callAsN8n(world.t, "/n8n/overdue/claim", { runId: "1" });
  await callAsN8n(world.t, "/n8n/deliveries/report", {
    deliveryId: body.jobs[0].deliveryId,
    runId: "1",
    status: "sent",
  });
  const [loan] = await world.borrower.query(api.loans.myRequests, {});
  expect(loan.activity[0]).toMatchObject({
    kind: "overdue",
    status: "sent",
    to: "borrower",
    at: Date.parse("2026-06-15T09:00:00Z"),
  });
});

test("a workflow failure is recorded once and shown to admins", async () => {
  const world = await neighbourhood();
  const failure = {
    executionId: "42",
    workflow: "Overdue reminders",
    message: "Convex answered 500",
  };
  await callAsN8n(world.t, "/n8n/failures", failure);
  await callAsN8n(world.t, "/n8n/failures", failure);
  const { workflows } = await world.admin.query(api.deliveries.problems, {});
  expect(workflows).toHaveLength(1);
  expect(workflows[0]).toMatchObject({ workflow: "Overdue reminders" });
});

test("the demo data gives you one overdue loan, once", async () => {
  const world = await neighbourhood();
  const seed = () =>
    world.t.mutation(internal.seed.demo, { email: "Omar@example.com" });
  await seed();
  expect(await seed()).toMatch(/already/);
  const { body } = await callAsN8n(world.t, "/n8n/overdue/claim", { runId: "1" });
  expect(body.jobs).toHaveLength(1);
  expect(body.jobs[0]).toMatchObject({ to: "omar@example.com", kind: "overdue" });
});
