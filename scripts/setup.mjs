// Creates n8n/.env with fresh secrets, then gives Convex its copy of them.
// Safe to run again: existing secrets are kept.
//
//   npm run setup -- https://your-app.clerk.accounts.dev
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { parseEnv } from "node:util";

const FILE = "n8n/.env";
const GENERATED = [
  "N8N_ENCRYPTION_KEY",
  "CONVEX_TO_N8N_SECRET",
  "N8N_TO_CONVEX_SECRET",
];

const issuer = process.argv[2];
if (issuer && !/^https:\/\/[^/]+$/.test(issuer)) {
  console.error("The Clerk address should look like https://name.clerk.accounts.dev");
  process.exit(1);
}

let text = readFileSync(existsSync(FILE) ? FILE : `${FILE}.example`, "utf8");
for (const name of GENERATED) {
  text = text.replace(
    new RegExp(`^${name}=\\s*$`, "m"),
    `${name}=${randomBytes(32).toString("hex")}`,
  );
}
writeFileSync(FILE, text, { mode: 0o600 });
console.log(`${FILE} is ready`);

const secrets = parseEnv(text);
const values = {
  CONVEX_TO_N8N_SECRET: secrets.CONVEX_TO_N8N_SECRET,
  N8N_TO_CONVEX_SECRET: secrets.N8N_TO_CONVEX_SECRET,
  N8N_WEBHOOK_URL: "http://127.0.0.1:5678/webhook/lendloop-delivery",
  ...(issuer && { CLERK_JWT_ISSUER_DOMAIN: issuer }),
};

const require = createRequire(import.meta.url);
const convex = join(dirname(require.resolve("convex/package.json")), "bin/main.js");
for (const [name, value] of Object.entries(values)) {
  // The value goes through stdin, so it never shows up in a process list.
  const { status } = spawnSync(process.execPath, [convex, "env", "set", name], {
    input: value,
    stdio: ["pipe", "inherit", "inherit"],
  });
  if (status !== 0) process.exit(1);
}
if (!issuer) {
  console.log("Next: npx convex env set CLERK_JWT_ISSUER_DOMAIN <your Clerk address>");
}
