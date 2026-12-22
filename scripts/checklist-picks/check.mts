// Checks the baby checklist's picks (src/lib/checklist-picks.ts) for dead
// links and recalls, and keeps one GitHub issue about what it finds. It never
// changes a pick: a person chooses each replacement. The rules are in
// report.mts. .github/workflows/checklist-picks.yml runs it every week.
//
//   node scripts/checklist-picks/check.mts            prints what it finds
//   node scripts/checklist-picks/check.mts --issue    also opens or updates the issue
//
// It asks CPSC for recalls of everything, and the US Transportation
// Department for child seat recalls (NHTSA's). Neither needs a key.

import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { CHECKLIST_PICKS, PICKS_CHECKED, pickTitle } from "../../src/lib/checklist-picks.ts";
import { PAGE_REQUEST_HEADERS, readProductPage } from "../../src/lib/product-page.ts";
import {
  ageFinding,
  allPicks,
  cpscRecalls,
  issueBody,
  ISSUE_LABEL,
  ISSUE_TITLE,
  linkFindings,
  nextStep,
  nhtsaRecalls,
  readLink,
  recallFindings,
  recallsSince,
  type EntryPick,
  type LinkResult,
  type PageRead,
  type PastIssue,
  type Recall,
} from "./report.mts";

/** Pages read at once from one store. Few enough that a store doesn't mind. */
const AT_ONCE = 4;
const TIMEOUT_MS = 20_000;

async function getJson(url: string): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`${new URL(url).hostname} answered ${response.status}`);
      return await response.json();
    } catch (error) {
      if (attempt === 3) throw error;
      await sleep(3_000);
    }
  }
}

/** Every recall since the picks were last checked by hand. Fails when either source can't be read. */
async function readRecalls(since: string): Promise<Recall[]> {
  const [cpsc, nhtsa] = await Promise.all([
    getJson(`https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallDateStart=${since}`),
    getJson(
      `https://data.transportation.gov/resource/6axg-epim.json?${new URLSearchParams({
        $limit: "1000",
        $where: `recall_type='Child Seat' AND report_received_date >= '${since}'`,
      })}`,
    ),
  ]);
  return [...cpscRecalls(cpsc), ...nhtsaRecalls(nhtsa)];
}

async function readPage(url: string): Promise<PageRead | { error: string }> {
  try {
    const response = await fetch(url, { headers: PAGE_REQUEST_HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const html = await response.text();
    const title = response.ok ? (readProductPage(html, response.url).title ?? null) : null;
    return { status: response.status, url: response.url, title, html };
  } catch (error) {
    return { error: error instanceof Error && error.name === "TimeoutError" ? "the store didn't answer in time" : "the store couldn't be reached" };
  }
}

/** Reads every pick's page, a few at a time from each store. */
async function readLinks(picks: EntryPick[]): Promise<(EntryPick & { result: LinkResult })[]> {
  const byStore = new Map<string, EntryPick[]>();
  for (const pick of picks) {
    const store = new URL(pick.pick.url).hostname;
    byStore.set(store, [...(byStore.get(store) ?? []), pick]);
  }
  const results: (EntryPick & { result: LinkResult })[] = [];
  await Promise.all(
    [...byStore.values()].map(async (waiting) => {
      const worker = async () => {
        for (let next = waiting.shift(); next; next = waiting.shift()) {
          let result = readLink(next.pick, await readPage(next.pick.url));
          // Ask again before saying a page is gone or can't be read.
          if (result.kind === "gone" || result.kind === "unread") {
            await sleep(2_000);
            const again = readLink(next.pick, await readPage(next.pick.url));
            // Two different answers don't say it's gone.
            if (again.kind !== "unread" || result.kind === "unread") result = again;
            else result = { kind: "unread", why: "the store gave two different answers" };
          }
          results.push({ ...next, result });
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, worker));
    }),
  );
  return results;
}

// ── GitHub ──────────────────────────────────────────────────────────────

const repo = process.env.GITHUB_REPOSITORY ?? "";

async function github<T>(method: string, path: string, body?: unknown, allow: number[] = []): Promise<T | null> {
  const response = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20_000),
  });
  if (allow.includes(response.status)) return null;
  if (!response.ok) throw new Error(`GitHub answered ${response.status} to ${method} ${path}`);
  return (await response.json()) as T;
}

/** The issues this check opened. Only the workflow's own count, since anyone can open one here. */
async function pastIssues(): Promise<PastIssue[]> {
  type Row = { number: number; state: "open" | "closed"; body: string | null; closed_at: string | null };
  const query = new URLSearchParams({ state: "all", creator: "github-actions[bot]", labels: ISSUE_LABEL, per_page: "100" });
  const rows = (await github<Row[]>("GET", `/issues?${query}`)) ?? [];
  return rows.map((row) => ({ number: row.number, state: row.state, body: row.body ?? "", closedAt: row.closed_at }));
}

async function main() {
  const now = new Date();
  const picks = allPicks(CHECKLIST_PICKS);
  const [recalls, links] = await Promise.all([readRecalls(recallsSince(PICKS_CHECKED)), readLinks(picks)]);

  const findings = [...recallFindings(picks, recalls), ...linkFindings(links), ...ageFinding(PICKS_CHECKED, now)];
  const unread = links.flatMap(({ pick, result }) => (result.kind === "unread" ? [{ pick, why: result.why }] : []));

  const summary = [
    `Checked ${picks.length} picks against ${recalls.length} recalls since ${recallsSince(PICKS_CHECKED)}, and read ${links.length - unread.length} of ${links.length} links.`,
    "",
    ...(findings.length > 0 ? findings.map((f) => `- ${f.section}: ${f.line}`) : ["Nothing to look at."]),
    "",
    ...unread.map(({ pick, why }) => `- Not read: ${pickTitle(pick)}, ${new URL(pick.url).hostname}: ${why}`),
  ].join("\n");
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);

  if (process.argv.includes("--issue")) {
    const step = nextStep(findings, unread.map(({ pick }) => pick.url), await pastIssues(), now);
    if (step.do === "open") {
      // 422 means the label is already there.
      await github("POST", "/labels", { name: ISSUE_LABEL, color: "FBCA04", description: "Opened by the weekly check of the checklist's picks" }, [422]);
      await github("POST", "/issues", { title: ISSUE_TITLE, labels: [ISSUE_LABEL], body: issueBody(step.findings, unread) });
    } else if (step.do === "update") {
      await github("PATCH", `/issues/${step.number}`, { body: issueBody(step.findings, unread) });
      if (step.added.length > 0) {
        const lines = step.added.map((f) => `- ${f.line}`).join("\n");
        await github("POST", `/issues/${step.number}/comments`, { body: `New this week:\n\n${lines}` });
      }
    } else if (step.do === "close") {
      await github("POST", `/issues/${step.number}/comments`, { body: "This week's check found nothing left to look at." });
      await github("PATCH", `/issues/${step.number}`, { state: "closed", state_reason: "completed" });
    }
    console.log(`\nIssue: ${step.do}`);
  }

  // With no page read at all, the stores have started refusing this check.
  // Fail, so the run shows red instead of quietly checking nothing.
  if (unread.length === links.length) throw new Error("No store showed its page, so no link was checked.");
}

await main();
