// Runs an internal Convex function for one person, by email:
//   npm run make-admin -- you@example.com
//   npm run demo-data -- you@example.com
// Typing the JSON by hand works too, but its quoting differs between shells.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const COMMANDS = {
  "make-admin": (email) => ["users:setRole", { email, role: "admin" }],
  "demo-data": (email) => ["seed:demo", { email }],
};

const [command, email] = process.argv.slice(2);
if (!email?.includes("@")) {
  console.error(`Usage: npm run ${command} -- you@example.com`);
  process.exit(1);
}

const [name, args] = COMMANDS[command](email);
const require = createRequire(import.meta.url);
const convex = join(dirname(require.resolve("convex/package.json")), "bin/main.js");
const { status } = spawnSync(
  process.execPath,
  [convex, "run", name, JSON.stringify(args)],
  { stdio: ["ignore", "inherit", "inherit"] },
);
if (status === 0) console.log("Done.");
process.exit(status ?? 1);
