// What the weekly check of the baby checklist's picks looks for, and what it
// does with what it finds. check.mts reads the store pages and the recalls,
// and passes them here. Nothing in this file uses the network, so
// report.test.mts can test all of it.

import { storeItemKey } from "../../src/lib/retailers.ts";
import { pickTitle, type ChecklistPick, type ChecklistPicks } from "../../src/lib/checklist-picks.ts";

/** A pick and the checklist entry it's under. */
export interface EntryPick {
  entry: string;
  pick: ChecklistPick;
}

export function allPicks(picks: Record<string, ChecklistPicks>): EntryPick[] {
  return Object.entries(picks).flatMap(([entry, { picks: list }]) => list.map((pick) => ({ entry, pick })));
}

// ── Words ───────────────────────────────────────────────────────────────

/** Lowercase words with no accents or punctuation: "Dr. Brown's" → "dr browns". */
function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function hasWords(text: string, words: string): boolean {
  return ` ${text} `.includes(` ${words} `);
}

/**
 * What a recall may call the brand, when it isn't what the pick calls it.
 * Without a line here, the pick's own brand is looked for.
 */
const BRAND_NAMES: Record<string, string[]> = {
  "Philips Avent": ["avent"],
  "Newton Baby": ["newton"],
  "Guava Family": ["guava"],
  "Kyte Baby": ["kyte"],
  "Frida Baby": ["frida", "fridababy"],
};

/**
 * Words that say what kind of thing a pick is. Any other word in its name,
 * such as "SnugRide" or "Kiwi", tells it apart from the brand's other products.
 */
const COMMON_WORDS = new Set(
  (
    "a adjustable all and anti baby backpack bag bath bedside blanket bottle bottles bouncer breast breathable " +
    "camera car carrier chair classic colic convertible cool cotton crib deluxe diaper digital double dryer ear " +
    "electric evaporative feeding first foam folding for full glider gym high humidifier in infant kick light machine " +
    "manual mattress microwave mini mist monitor mount nasal natural neck night nursing one options original ottoman " +
    "oz pack pail pillow play playard portable premium pro pump quick read recliner rectal rotating seat season set " +
    "silicone single size sleep sleeper soft sound sprout stage standard steam steel sterilizer stroller support swaddle " +
    "swivel the thermometer to toddler tog travel tray tub up video wall washer wearable white wide with wrap wraps yard"
  ).split(" "),
);

/** The words in a pick's name that tell it apart from the brand's other products. */
function ownWords(pick: ChecklistPick): string[] {
  const brand = new Set(plain(pick.brand).split(" "));
  return plain(pick.name)
    .split(" ")
    .filter((word) => word.length > 2 && !/^\d+$/.test(word) && !COMMON_WORDS.has(word) && !brand.has(word));
}

// ── Recalls ─────────────────────────────────────────────────────────────

export interface Recall {
  /** Unique across both sources: "cpsc:27012" or "nhtsa:26C006000". */
  id: string;
  /** YYYY-MM-DD. */
  date: string;
  title: string;
  url: string;
  /** The names of who made it and what it is. The brand is looked for here. */
  names: string;
  /** The rest of the notice. */
  details: string;
}

type Json = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value : "");
const list = (value: unknown) => (Array.isArray(value) ? (value as Json[]) : []);

/** An answer from CPSC's recall API (saferproducts.gov). */
export function cpscRecalls(data: unknown): Recall[] {
  if (!Array.isArray(data)) throw new Error("CPSC's recall list isn't a list");
  return (data as Json[]).map((r) => ({
    id: `cpsc:${text(r.RecallNumber) || r.RecallID}`,
    date: text(r.RecallDate).slice(0, 10),
    title: text(r.Title),
    url: text(r.URL),
    names: [
      text(r.Title),
      ...[r.Products, r.Manufacturers, r.Importers, r.Distributors].flatMap(list).map((x) => text(x.Name)),
    ].join(" · "),
    details: text(r.Description),
  }));
}

/** Child seat rows from NHTSA's recall data (data.transportation.gov). */
export function nhtsaRecalls(data: unknown): Recall[] {
  if (!Array.isArray(data)) throw new Error("NHTSA's recall list isn't a list");
  return (data as Json[]).map((r) => ({
    id: `nhtsa:${text(r.nhtsa_id)}`,
    date: text(r.report_received_date).slice(0, 10),
    title: `${text(r.manufacturer)}: ${text(r.subject)}`,
    url: text((r.recall_link as Json | undefined)?.url),
    names: text(r.manufacturer),
    details: text(r.defect_summary),
  }));
}

/** Words that show a recall is about something for a baby. "HALO" also makes power banks. */
const FOR_BABIES = /\b(bab(y|ies)|infants?|newborns?|toddlers?|child(ren)?|nursery|crib|stroller|breast)\b/i;

/**
 * Whether a recall may be about a pick: "names" when it has the brand and a
 * word of the pick's own name, "brand" when it's the same brand's recall of
 * something else for babies, by the look of it. A person decides, so this
 * would rather match too much than miss one.
 */
export function recallMatch(pick: ChecklistPick, recall: Recall): "names" | "brand" | null {
  const names = plain(recall.names);
  const brands = BRAND_NAMES[pick.brand] ?? [plain(pick.brand)];
  if (!brands.some((brand) => hasWords(names, brand))) return null;
  const everything = `${names} ${plain(recall.details)}`;
  const own = ownWords(pick);
  // A name with only common words, such as "Nursing Pillow", has to be there whole.
  const named = own.length > 0 ? own.some((word) => hasWords(everything, word)) : hasWords(everything, plain(pick.name));
  if (named) return "names";
  return FOR_BABIES.test(`${recall.names} ${recall.details}`) ? "brand" : null;
}

/**
 * The first day of recalls to look at: a month before the picks were last
 * checked by hand. That check covered everything older, and the month is for
 * recalls that were published late.
 */
export function recallsSince(picksChecked: string): string {
  const [year, month] = picksChecked.split("-").map(Number);
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10);
}

// ── Links ───────────────────────────────────────────────────────────────

/** What a store answered for a pick's link. */
export interface PageRead {
  status: number;
  /** The address after redirects. */
  url: string;
  /** The product's name on the page, when it has one. */
  title: string | null;
  html: string;
}

export type LinkResult =
  | { kind: "ok" }
  /** The page is gone, or shows something else. */
  | { kind: "gone"; why: string }
  | { kind: "sold-out" }
  /** The store wouldn't show the page to a script, so nobody knows. */
  | { kind: "unread"; why: string };

const ROBOT_PAGE = /robot or human|verify you are (a )?human|captcha|click the button below to continue shopping/i;

/** The stock a page gives search engines: every offer, by its schema.org word. */
function stockWords(html: string): string[] {
  return [...html.matchAll(/schema\.org\/(InStock|LimitedAvailability|OnlineOnly|PreOrder|BackOrder|OutOfStock|SoldOut|Discontinued)\b/g)].map(
    (match) => match[1],
  );
}

function samePage(asked: string, got: string): boolean {
  const key = storeItemKey(asked);
  if (key) return storeItemKey(got) === key;
  const path = (raw: string) => new URL(raw).pathname.replace(/\/+$/, "").toLowerCase();
  return path(asked) === path(got);
}

export function readLink(pick: ChecklistPick, page: PageRead | { error: string }): LinkResult {
  if ("error" in page) return { kind: "unread", why: page.error };
  if (page.status === 404 || page.status === 410) return { kind: "gone", why: `the page is gone (${page.status})` };
  if (page.status < 200 || page.status >= 300) return { kind: "unread", why: `the store answered ${page.status}` };
  // Amazon and Walmart answer 200 with a page that asks for a person.
  if (/\/(blocked|checkpoint)\b/.test(new URL(page.url).pathname) || ROBOT_PAGE.test(page.title ?? "") || (!page.title && ROBOT_PAGE.test(page.html))) {
    return { kind: "unread", why: "the store asked for a person" };
  }
  if (!samePage(pick.url, page.url)) return { kind: "gone", why: `the link now opens ${page.url}` };
  if (!page.title) return { kind: "unread", why: "the page has no product name" };

  // A store can put another product at the same address.
  const title = plain(page.title);
  const words = [...ownWords(pick), ...plain(pick.brand).split(" ").filter((word) => word.length > 2)];
  if (!words.some((word) => title.includes(word))) return { kind: "gone", why: `the page now shows "${page.title}"` };

  const stock = stockWords(page.html);
  const gone = ["OutOfStock", "SoldOut", "Discontinued"];
  if (stock.length > 0 && stock.every((word) => gone.includes(word))) return { kind: "sold-out" };
  return { kind: "ok" };
}

// ── Findings ────────────────────────────────────────────────────────────

export interface Finding {
  /** The same problem has the same key every week, so it's reported once. */
  key: string;
  section: "Recalls" | "Links" | "Sold out" | "Time for a check";
  line: string;
}

/** Text from outside, made safe to put in an issue: no links, code, pings or line breaks. */
function quoted(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/[<>[\]`*_|\\]/g, "")
    .replace(/@/g, "")
    .trim()
    .slice(0, 200);
}

export function recallFindings(picks: EntryPick[], recalls: Recall[]): Finding[] {
  const findings: Finding[] = [];
  for (const recall of [...recalls].sort((a, b) => b.date.localeCompare(a.date))) {
    const matches = picks.flatMap(({ entry, pick }) => {
      const match = recallMatch(pick, recall);
      return match ? [{ entry, pick, match }] : [];
    });
    if (matches.length === 0) continue;
    const named = matches.filter((m) => m.match === "names");
    const about = named.length > 0 ? named : matches;
    const picksText = about.map((m) => `${pickTitle(m.pick)} (\`${m.entry}\`)`).join(", ");
    const link = /^https:\/\/[^\s()]+$/.test(recall.url) ? `[${quoted(recall.title)}](${recall.url})` : quoted(recall.title);
    findings.push({
      key: `recall:${recall.id}`,
      section: "Recalls",
      line:
        named.length > 0
          ? `**May be this pick:** ${picksText}. ${link}, ${recall.date}.`
          : `Same brand, probably another product: ${picksText}. ${link}, ${recall.date}.`,
    });
  }
  // The ones that name a pick go first.
  return findings.sort((a, b) => Number(b.line.startsWith("**")) - Number(a.line.startsWith("**")));
}

export function linkFindings(results: { entry: string; pick: ChecklistPick; result: LinkResult }[]): Finding[] {
  return results.flatMap(({ entry, pick, result }): Finding[] => {
    const name = `${pickTitle(pick)} (\`${entry}\`)`;
    if (result.kind === "gone") {
      return [{ key: `gone:${pick.url}`, section: "Links", line: `${name}: ${quoted(result.why)}. ${pick.url}` }];
    }
    if (result.kind === "sold-out") return [{ key: `sold-out:${pick.url}`, section: "Sold out", line: `${name}: ${pick.url}` }];
    return [];
  });
}

/** A finding when the last check by hand is more than three months old. */
export function ageFinding(picksChecked: string, now: Date): Finding[] {
  const [year, month] = picksChecked.split("-").map(Number);
  // The month counts from its end: checked in November, due from March.
  if (now < new Date(Date.UTC(year, month + 3, 1))) return [];
  return [
    {
      key: `age:${picksChecked}`,
      section: "Time for a check",
      line: `Someone last checked the picks by hand in ${picksChecked}. Check their prices, and Amazon's and Walmart's pages, then change \`PICKS_CHECKED\`.`,
    },
  ];
}

// ── The issue ───────────────────────────────────────────────────────────

export const ISSUE_TITLE = "Check the baby checklist's picks";
export const ISSUE_LABEL = "checklist picks";
const SAVED_START = "<!-- picks-check:";

/** An issue this check opened before. */
export interface PastIssue {
  number: number;
  state: "open" | "closed";
  body: string;
  /** When it was closed. Null while it's open. */
  closedAt: string | null;
}

/** The findings an issue lists, from the copy hidden at the end of its body. */
function findingsIn(body: string): Finding[] {
  const start = body.indexOf(SAVED_START);
  if (start < 0) return [];
  const end = body.indexOf("-->", start);
  try {
    const saved: unknown = JSON.parse(body.slice(start + SAVED_START.length, end));
    return Array.isArray(saved) ? (saved as Finding[]).filter((f) => typeof f?.key === "string") : [];
  } catch {
    return [];
  }
}

export function issueBody(findings: Finding[], unread: { pick: ChecklistPick; why: string }[]): string {
  const sections = (["Recalls", "Links", "Sold out", "Time for a check"] as const).flatMap((section) => {
    const lines = findings.filter((f) => f.section === section).map((f) => `- ${f.line}`);
    return lines.length > 0 ? [`## ${section}`, "", ...lines, ""] : [];
  });
  const byStore = new Map<string, number>();
  for (const { pick } of unread) {
    const store = new URL(pick.url).hostname.replace(/^www\./, "");
    byStore.set(store, (byStore.get(store) ?? 0) + 1);
  }
  return [
    "The weekly check of the baby checklist's picks (`src/lib/checklist-picks.ts`) found these. Choose a replacement for a pick that's recalled or gone. If nothing needs changing, close this issue, and the check won't bring the same recall up again.",
    "",
    ...sections,
    ...(byStore.size > 0
      ? [`Links it couldn't read: ${[...byStore].map(([store, count]) => `${count} at ${store}`).join(", ")}. Their recalls were still checked.`, ""]
      : []),
    // JSON.stringify leaves ">" alone, and "-->" would end the comment early.
    `${SAVED_START}${JSON.stringify(findings).replace(/>/g, "\\u003e")}-->`,
  ].join("\n");
}

export type IssueStep =
  | { do: "nothing" }
  | { do: "open"; findings: Finding[] }
  /** `added` are the findings it didn't have yet. They go in a comment, so people hear about them. */
  | { do: "update"; number: number; findings: Finding[]; added: Finding[] }
  | { do: "close"; number: number };

const ASK_AGAIN_DAYS = 30;

/**
 * What to do about this week's findings. There's one open issue at a time.
 * Closing one means someone looked: its recalls never come back, and its links
 * and stock come back only if they're still wrong 30 days later. A link the
 * store wouldn't show this week (`unread`) keeps what the open issue says
 * about it.
 */
export function nextStep(findings: Finding[], unread: string[], issues: PastIssue[], now: Date): IssueStep {
  const settled = new Set<string>();
  for (const issue of issues) {
    if (issue.state !== "closed") continue;
    const recent = issue.closedAt !== null && now.getTime() - Date.parse(issue.closedAt) < ASK_AGAIN_DAYS * 86_400_000;
    for (const { key } of findingsIn(issue.body)) if (recent || key.startsWith("recall:")) settled.add(key);
  }
  const open = issues.find((issue) => issue.state === "open");
  const left = findings.filter((f) => !settled.has(f.key));
  if (!open) return left.length > 0 ? { do: "open", findings: left } : { do: "nothing" };

  const before = findingsIn(open.body);
  const unknown = new Set(unread.flatMap((url) => [`gone:${url}`, `sold-out:${url}`]));
  const all = [...left, ...before.filter((f) => unknown.has(f.key))];
  if (all.length === 0) return { do: "close", number: open.number };
  const had = new Set(before.map((f) => f.key));
  return { do: "update", number: open.number, findings: all, added: left.filter((f) => !had.has(f.key)) };
}
