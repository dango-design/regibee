import { test } from "node:test";
import assert from "node:assert/strict";
import { CHECKLIST_PICKS, type ChecklistPick } from "../../src/lib/checklist-picks.ts";
import {
  ageFinding,
  allPicks,
  cpscRecalls,
  issueBody,
  linkFindings,
  nextStep,
  nhtsaRecalls,
  readLink,
  recallFindings,
  recallMatch,
  recallsSince,
  type Finding,
  type PastIssue,
  type Recall,
} from "./report.mts";

const pick = (brand: string, name: string, url = "https://www.target.com/p/thing/-/A-12345678"): ChecklistPick => ({
  brand,
  name,
  url,
  price: "$50",
  goodFor: "Anyone",
});

const recall = (names: string, details = "", extra: Partial<Recall> = {}): Recall => ({
  id: "cpsc:27001",
  date: "2026-12-10",
  title: names,
  url: "https://www.cpsc.gov/Recalls/2027/Something",
  names,
  details,
  ...extra,
});

// ── Recalls ─────────────────────────────────────────────────────────────

test("a recall with the brand and a word of the pick's own name names the pick", () => {
  const seat = pick("Graco", "SnugRide SnugFit 35 DLX");
  assert.equal(recallMatch(seat, recall("Graco Children's Products, Inc.", "Graco is recalling certain SnugRide Turn & Slide child seats")), "names");
  // Accents and punctuation don't matter.
  assert.equal(recallMatch(pick("BabyBjörn", "Baby Carrier Harmony"), recall("BabyBjorn Recalls Harmony Carriers")), "names");
  assert.equal(recallMatch(pick("Dr. Brown's", "Anti-Colic Options+ Wide-Neck Bottles, 5 oz (3-pack)"), recall("Dr. Brown’s Recalls Bottles", "for infants")), "brand");
});

test("the same brand's recall of something else for babies is worth a look", () => {
  const washer = pick("Baby Brezza", "Bottle Washer Pro");
  assert.equal(recallMatch(washer, recall("Baby Brezza Enterprises Recalls SuperFast Sterilizer Dryers")), "brand");
});

test("another company's product with the brand's name isn't", () => {
  const bassinet = pick("HALO", "BassiNest Swivel Sleeper 3.0");
  assert.equal(recallMatch(bassinet, recall("Alliance Sports Group Recalls HALO Power Banks", "The power banks can overheat")), null);
  assert.equal(recallMatch(pick("Boba", "Wrap Baby Carrier"), recall("Hallmark Recalls Cad Bane Ornaments", "from The Book of Boba Fett")), null);
});

test("a brand only in the details isn't a match", () => {
  assert.equal(recallMatch(pick("Graco", "Extend2Fit 3-in-1 Car Seat"), recall("Evenflo Company, Inc.", "Fits strollers from Graco, for infants")), null);
});

test("a name with only common words has to be there whole", () => {
  const pillow = pick("Boppy", "Nursing Pillow");
  assert.equal(recallMatch(pillow, recall("Boppy Recalls Newborn Loungers", "for infants")), "brand");
  assert.equal(recallMatch(pillow, recall("Boppy Recalls Nursing Pillow Covers")), "names");
});

test("a brand is found by the shorter name recalls use", () => {
  assert.equal(recallMatch(pick("Guava Family", "Lotus Travel Crib"), recall("Guava Recalls Lotus Bassinet Kits")), "names");
  assert.equal(recallMatch(pick("Philips Avent", "Microwave Steam Sterilizer"), recall("Avent Recalls Baby Monitors")), "brand");
  assert.equal(recallMatch(pick("Philips Avent", "Microwave Steam Sterilizer"), recall("Ride Aventon Recalls E-Bicycles for children")), null);
});

test("every real pick is found by a recall of itself", () => {
  for (const { entry, pick: real } of allPicks(CHECKLIST_PICKS)) {
    const itself = recall(`${real.brand} Recalls ${real.name}`);
    assert.equal(recallMatch(real, itself), "names", `${entry}: ${real.brand} ${real.name}`);
  }
});

test("both sources' rows are read", () => {
  const [cpsc] = cpscRecalls([
    {
      RecallID: 1,
      RecallNumber: "27012",
      RecallDate: "2026-12-10T00:00:00",
      Title: "Acme Recalls Cribs",
      URL: "https://www.cpsc.gov/Recalls/2027/Acme",
      Description: "The slats can break.",
      Products: [{ Name: "Acme Dream Crib" }],
      Manufacturers: [{ Name: "Acme Nursery" }],
    },
  ]);
  assert.equal(cpsc.id, "cpsc:27012");
  assert.equal(cpsc.date, "2026-12-10");
  assert.match(cpsc.names, /Acme Dream Crib.*Acme Nursery/);

  const [nhtsa] = nhtsaRecalls([
    {
      nhtsa_id: "26C006000",
      report_received_date: "2026-08-20T00:00:00.000",
      manufacturer: "Britax Child Safety, Inc.",
      subject: "Handle May Detach",
      defect_summary: "certain B-Safe seats",
      recall_link: { url: "https://www.nhtsa.gov/recalls?nhtsaId=26C006000" },
    },
  ]);
  assert.equal(nhtsa.id, "nhtsa:26C006000");
  assert.equal(nhtsa.url, "https://www.nhtsa.gov/recalls?nhtsaId=26C006000");
  // An error page in place of the list must not read as "no recalls".
  assert.throws(() => cpscRecalls({ error: "down" }));
  assert.throws(() => nhtsaRecalls({ error: "down" }));
});

test("one line per recall, the ones that name a pick first, with nothing from outside that GitHub would act on", () => {
  const picks = [
    { entry: "crib", pick: pick("Acme", "Dreamer Crib") },
    { entry: "bouncer", pick: pick("Acme", "Bounceroo") },
  ];
  const findings = recallFindings(picks, [
    recall("Acme Recalls Baby Bottles", "", { id: "cpsc:1", date: "2026-12-20" }),
    recall("Acme Recalls Dreamer Cribs @everyone [click](https://bad.example)", "", { id: "cpsc:2", date: "2026-12-01" }),
  ]);
  assert.deepEqual(findings.map((f) => f.key), ["recall:cpsc:2", "recall:cpsc:1"]);
  assert.match(findings[0].line, /^\*\*May be this pick:\*\* Acme Dreamer Crib/);
  assert.doesNotMatch(findings[0].line, /@|Bounceroo|\[click\]/);
  assert.match(findings[1].line, /Dreamer Crib.*Bounceroo/);
});

test("recalls are read from a month before the last check by hand", () => {
  assert.equal(recallsSince("2026-11"), "2026-10-01");
  assert.equal(recallsSince("2027-01"), "2026-12-01");
});

// ── Links ───────────────────────────────────────────────────────────────

const page = (status: number, title: string | null, url = "https://www.target.com/p/thing/-/A-12345678", html = "") => ({ status, title, url, html });

test("a page that shows the product is fine", () => {
  const crib = pick("Babyletto", "Hudson 3-in-1 Convertible Crib");
  assert.deepEqual(readLink(crib, page(200, "Babyletto Hudson 3-in-1 Convertible Crib - Black")), { kind: "ok" });
  // Target changes the words in a link, but not the number.
  assert.deepEqual(readLink(crib, page(200, "Babyletto Hudson", "https://www.target.com/p/new-words/-/A-12345678")), { kind: "ok" });
});

test("a missing page, another address and another product are all gone", () => {
  const crib = pick("Babyletto", "Hudson 3-in-1 Convertible Crib");
  assert.equal(readLink(crib, page(404, null)).kind, "gone");
  assert.equal(readLink(crib, page(200, "Cribs", "https://www.target.com/c/cribs/-/N-5xtk5")).kind, "gone");
  assert.equal(readLink(crib, page(200, "Garden Hose")).kind, "gone");
  // IKEA sends a product it no longer sells to its category page.
  const chair = pick("IKEA", "Antilop High Chair with Tray", "https://www.ikea.com/us/en/p/antilop-high-chair-s29067293/");
  assert.equal(readLink(chair, page(200, "Products", "https://www.ikea.com/us/en/cat/products-products/")).kind, "gone");
});

test("a store that asks for a person says nothing about the product", () => {
  const amazon = pick("Vicks", "ComfortFlex", "https://www.amazon.com/dp/B000000000");
  const same = "https://www.amazon.com/dp/B000000000";
  assert.equal(readLink(amazon, page(200, null, same, "Click the button below to continue shopping")).kind, "unread");
  assert.equal(readLink(amazon, page(200, null, "https://www.amazon.com/checkpoint/continue?token=1")).kind, "unread");
  assert.equal(readLink(amazon, page(503, null, same)).kind, "unread");
  assert.equal(readLink(amazon, { error: "the store didn't answer in time" }).kind, "unread");
  const walmart = pick("Graco", "Olivia", "https://www.walmart.com/ip/Graco-Olivia/5318328830");
  assert.equal(readLink(walmart, page(200, "Robot or human?", "https://www.walmart.com/blocked?url=abc")).kind, "unread");
});

test("sold out only when every offer on the page is", () => {
  const same = "https://levoit.com/products/sprout";
  const humidifier = pick("Levoit", "Sprout Evaporative Humidifier", same);
  const out = '{"availability":"https://schema.org/OutOfStock"}';
  assert.equal(readLink(humidifier, page(200, "Levoit Sprout", same, out)).kind, "sold-out");
  assert.equal(readLink(humidifier, page(200, "Levoit Sprout", same, `${out}{"availability":"https://schema.org/InStock"}`)).kind, "ok");
});

// ── The issue ───────────────────────────────────────────────────────────

const NOW = new Date("2026-12-21T15:00:00Z");
const url = "https://www.target.com/p/thing/-/A-12345678";
const dead: Finding = linkFindings([{ entry: "crib", pick: pick("Acme", "Dreamer Crib"), result: { kind: "gone", why: "the page is gone (404)" } }])[0];
const recalled: Finding = { key: "recall:cpsc:2", section: "Recalls", line: "Acme --> Dreamer" };
const issue = (state: "open" | "closed", findings: Finding[], closedAt: string | null = null): PastIssue => ({
  number: 7,
  state,
  body: issueBody(findings, []),
  closedAt,
});

test("the picks are due for a check by hand three months after the last one", () => {
  assert.deepEqual(ageFinding("2026-11", new Date("2027-02-28T12:00:00Z")), []);
  assert.equal(ageFinding("2026-11", new Date("2027-03-01T12:00:00Z")).length, 1);
});

test("the first finding opens an issue, and none opens nothing", () => {
  assert.deepEqual(nextStep([], [], [], NOW), { do: "nothing" });
  assert.deepEqual(nextStep([dead], [], [], NOW), { do: "open", findings: [dead] });
});

test("an open issue is updated, and only what's new is called new", () => {
  assert.deepEqual(nextStep([recalled, dead], [], [issue("open", [recalled])], NOW), {
    do: "update",
    number: 7,
    findings: [recalled, dead],
    added: [dead],
  });
  assert.deepEqual(nextStep([], [], [issue("open", [dead])], NOW), { do: "close", number: 7 });
});

test("a link the store wouldn't show this week stays on the open issue", () => {
  assert.deepEqual(nextStep([], [url], [issue("open", [dead])], NOW), { do: "update", number: 7, findings: [dead], added: [] });
});

test("a closed issue's recalls never come back, and its links do after 30 days", () => {
  const lastWeek = issue("closed", [recalled, dead], "2026-12-14T00:00:00Z");
  assert.deepEqual(nextStep([recalled, dead], [], [lastWeek], NOW), { do: "nothing" });
  const longAgo = issue("closed", [recalled, dead], "2026-10-14T00:00:00Z");
  assert.deepEqual(nextStep([recalled, dead], [], [longAgo], NOW), { do: "open", findings: [dead] });
});
