#!/usr/bin/env node
// Vercel (team ssych) blocks any deploy whose commit author is not a team member.
// This check fails early, before a push or deploy, instead of a "Failed CLI deployment" email later.
// Usage: node scripts/check-commit-author.mjs [rev-range]   (default: HEAD)
// Extra allowed emails: ALLOWED_AUTHOR_EMAILS="a@x.com,b@y.com"
import { execFileSync } from "node:child_process";

const allowed = new Set(
  ["ssicevs@gmail.com", ...(process.env.ALLOWED_AUTHOR_EMAILS ?? "").split(",")]
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
);

const range = process.argv[2] ?? "HEAD";
const args = range.includes("..")
  ? ["log", "--format=%h %ae", range]
  : ["log", "-1", "--format=%h %ae", range];
const out = execFileSync("git", args, { encoding: "utf8" }).trim();

const bad = out
  .split("\n")
  .filter(Boolean)
  .map((l) => l.split(" "))
  .filter(([, email]) => !allowed.has(email.toLowerCase()));

if (bad.length) {
  console.error("Commit author is not a member of the ssych Vercel team, so Vercel will block the deploy:");
  for (const [sha, email] of bad) console.error(`  ${sha}  ${email}`);
  console.error(`Allowed: ${[...allowed].join(", ")}`);
  console.error('Fix: git config user.email ssicevs@gmail.com, then commit again (new commit, no history rewrite).');
  process.exit(1);
}
