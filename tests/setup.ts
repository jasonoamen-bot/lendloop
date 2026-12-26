/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { signedHeaders } from "../convex/lib/signing";

const modules = import.meta.glob("../convex/**/*.ts");

export const TODAY = "2026-06-10";
export const NOON = Date.parse(`${TODAY}T12:00:00Z`);

export const drill = {
  name: "Cordless drill",
  category: "power-tools" as const,
  condition: "good" as const,
  description: "18V with two batteries",
};

export type Backend = ReturnType<typeof convexTest<typeof schema.tables>>;

/** A lender, a borrower, an uninvolved neighbour and an admin. */
export async function neighbourhood() {
  const t = convexTest(schema, modules);
  const person = async (first: string) => {
    const as = t.withIdentity({
      issuer: "https://clerk.test",
      subject: first.toLowerCase(),
      name: `${first} Example`,
      email: `${first.toLowerCase()}@example.com`,
    });
    await as.mutation(api.users.store, {});
    return as;
  };
  const lender = await person("Lena");
  const borrower = await person("Bola");
  const other = await person("Omar");
  const admin = await person("Ada");
  await t.mutation(internal.users.setRole, {
    email: "ada@example.com",
    role: "admin",
  });
  const toolId = await lender.mutation(api.tools.create, drill);
  return { t, lender, borrower, other, admin, toolId };
}

/** Calls a Convex HTTP endpoint the way n8n does. */
export async function callAsN8n(
  t: { fetch: (path: string, init?: RequestInit) => Promise<Response> },
  path: string,
  payload: unknown,
  secret = process.env.N8N_TO_CONVEX_SECRET!,
) {
  const body = JSON.stringify(payload);
  const response = await t.fetch(path, {
    method: "POST",
    headers: await signedHeaders(secret, path, body),
    body,
  });
  return { status: response.status, body: await response.json() };
}
