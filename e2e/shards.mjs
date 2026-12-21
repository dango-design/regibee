#!/usr/bin/env node
// Splits the end-to-end test files across GitHub's machines so each one takes
// about as long, for .github/workflows/e2e.yml.
//
//   node e2e/shards.mjs 2/4             the files for machine 2 of 4, one per line
//   node e2e/shards.mjs timings         rewrites e2e/timings.json from the last 5 full runs
//   node e2e/shards.mjs timings ID ...  rewrites it from the runs you name
//
// Playwright's own --shard cuts the test list into equal counts, in file name
// order. The slow files sit together in the middle of the alphabet, so one
// machine took 3 minutes and another 8. This hands out files by how long they
// took instead, slowest first, each to the machine with the least so far.
//
// Every file goes to exactly one machine. A file missing from timings.json,
// such as a new one, counts as an average file. Out-of-date timings only make
// the machines less even, never skip a test. They did: by 2026-12-20, 40 of 98
// files were missing and some had grown sixfold, so one machine took 22
// minutes and another 9. Machine 1 now warns when many files are missing.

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

const [command] = process.argv.slice(2);

// How many full runs `timings` reads when it isn't given any.
const RECENT_RUNS = 5;
// Machine 1 warns when this many test files or more have no time.
const MISSING_WARNING = 5;

// The seconds each file's passing tests took in one run. The list reporter
// prints a line for each test that passed, with its time, in seconds or, past
// a minute, in minutes:
//   ✓  12 e2e/groups.spec.ts:20:1 › a guest list saved … (41.5s)
//   ✓  23 e2e/edit-links.spec.ts:15:1 › an edit link opens … (1.1m)
// Until 2026-12-20 this read only seconds, so the slowest tests counted as
// nothing.
function fileSeconds(runId) {
  const log = execFileSync("gh", ["run", "view", runId, "--log"], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const seconds = {};
  for (const line of log.split("\n")) {
    const match = /✓\s+\d+ e2e\/([\w.-]+\.spec\.ts):\d+:\d+ .*\((\d+(?:\.\d+)?)(ms|s|m)\)\s*$/.exec(line);
    if (!match) continue;
    const [, file, value, unit] = match;
    const factor = { ms: 0.001, s: 1, m: 60 }[unit];
    seconds[file] = (seconds[file] ?? 0) + Number(value) * factor;
  }
  return seconds;
}

// The newest passing runs whose machines ran the tests. Many runs reuse an
// earlier result and run nothing, so this looks further back than it keeps.
function recentFullRuns(count) {
  const runs = JSON.parse(
    execFileSync("gh", ["run", "list", "--workflow", "e2e.yml", "--status", "success", "--limit", "40", "--json", "databaseId"], {
      encoding: "utf8",
    }),
  );
  const full = [];
  for (const { databaseId } of runs) {
    const { jobs } = JSON.parse(execFileSync("gh", ["run", "view", String(databaseId), "--json", "jobs"], { encoding: "utf8" }));
    if (jobs.some((job) => /^End-to-end tests \(\d+\/\d+\)$/.test(job.name) && job.conclusion === "success")) {
      full.push(String(databaseId));
      if (full.length === count) break;
    }
  }
  return full;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

if (command === "timings") {
  const named = process.argv.slice(3);
  for (const id of named) if (!/^\d+$/.test(id)) stop(`"${id}" isn't a run id. Usage: node e2e/shards.mjs timings [run id ...]`);
  const runIds = named.length ? named : recentFullRuns(RECENT_RUNS);
  if (!runIds.length) stop("Found no passing run whose machines ran the tests.");
  // A file's time is the middle of its times across the runs, so one slow
  // machine or a test that timed out once doesn't skew the split.
  const perFile = {};
  for (const id of runIds) {
    const seconds = fileSeconds(id);
    if (!Object.keys(seconds).length) stop(`Run ${id} has no passing tests in its log.`);
    for (const [file, value] of Object.entries(seconds)) (perFile[file] ??= []).push(value);
    console.log(`Read run ${id}: ${Object.keys(seconds).length} files.`);
  }
  // A run of another branch can have files this one doesn't. Those are left out.
  const specFiles = new Set(readdirSync(here).filter((file) => file.endsWith(".spec.ts")));
  const sorted = Object.fromEntries(
    Object.keys(perFile)
      .filter((file) => specFiles.has(file))
      .sort()
      .map((file) => [file, Math.round(median(perFile[file]))]),
  );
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

// On GitHub, machine 1 puts a warning on the run when many files have no time.
// It goes to stderr, since the workflow reads the file list from stdout.
const missing = files.filter((file) => !(file in timings));
if (current === 1 && missing.length >= MISSING_WARNING) {
  console.error(
    `::warning title=e2e/timings.json is out of date::${missing.length} of ${files.length} test files have no time, so the machines may take very different times. ` +
      "Run `node e2e/shards.mjs timings` and commit e2e/timings.json.",
  );
}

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
