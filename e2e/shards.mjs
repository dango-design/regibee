#!/usr/bin/env node
// Splits the end-to-end test files across GitHub's machines so each one takes
// about as long, for .github/workflows/e2e.yml.
//
//   node e2e/shards.mjs 2/4          the files for machine 2 of 4, one per line
//   node e2e/shards.mjs timings ID   rewrites e2e/timings.json from run ID
//
// Playwright's own --shard cuts the test list into equal counts, in file name
// order. The slow files sit together in the middle of the alphabet, so one
// machine took 3 minutes and another 8. This hands out files by how long they
// took instead, slowest first, each to the machine with the least so far.
//
// Every file goes to exactly one machine. A file missing from timings.json,
// such as a new one, counts as an average file. Out-of-date timings only make
// the machines less even, never skip a test.

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const TIMINGS = path.join(here, "timings.json");

function stop(message) {
  console.error(message);
  process.exit(1);
}

const [command, runId] = process.argv.slice(2);

if (command === "timings") {
  if (!/^\d+$/.test(runId ?? "")) stop("Name a run: node e2e/shards.mjs timings <run id>");
  // The list reporter prints a line for each test that passed, with its time:
  //   ✓  12 e2e/groups.spec.ts:20:1 › a guest list saved … (41.5s)
  const log = execFileSync("gh", ["run", "view", runId, "--log"], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const seconds = {};
  for (const line of log.split("\n")) {
    const match = /✓\s+\d+ e2e\/([\w.-]+\.spec\.ts):\d+:\d+ .*\((\d+(?:\.\d+)?)(m?s)\)\s*$/.exec(line);
    if (!match) continue;
    const [, file, value, unit] = match;
    seconds[file] = (seconds[file] ?? 0) + Number(value) / (unit === "ms" ? 1000 : 1);
  }
  if (!Object.keys(seconds).length) stop(`Run ${runId} has no passing tests in its log.`);
  const sorted = Object.fromEntries(Object.keys(seconds).sort().map((file) => [file, Math.round(seconds[file])]));
  writeFileSync(TIMINGS, JSON.stringify(sorted, null, 2) + "\n");
  console.log(`Wrote the times of ${Object.keys(sorted).length} files to e2e/timings.json.`);
  process.exit(0);
}

const shard = /^(\d+)\/(\d+)$/.exec(command ?? "");
if (!shard) stop("Usage: node e2e/shards.mjs <n>/<total>, or node e2e/shards.mjs timings <run id>");
const current = Number(shard[1]);
const total = Number(shard[2]);
if (current < 1 || current > total) stop(`There is no machine ${current} of ${total}.`);

const files = readdirSync(here)
  .filter((file) => file.endsWith(".spec.ts"))
  .sort();
const timings = JSON.parse(readFileSync(TIMINGS, "utf8"));
const known = Object.values(timings);
const average = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 1;
const cost = (file) => timings[file] ?? average;

// Slowest first, ties by name, so every machine works out the same split.
const order = [...files].sort((a, b) => cost(b) - cost(a) || a.localeCompare(b));
const load = Array(total).fill(0);
const mine = [];
for (const file of order) {
  let lightest = 0;
  for (let i = 1; i < total; i++) if (load[i] < load[lightest]) lightest = i;
  load[lightest] += cost(file);
  if (lightest === current - 1) mine.push(file);
}

// Playwright reads each argument as a regular expression and runs every file
// whose path it matches. Starting with "e2e/" and ending with "$" keeps
// groups.spec.ts from also matching a file such as family-groups.spec.ts.
for (const file of mine.sort()) console.log(`e2e/${file.replaceAll(".", "\\.")}$`);
