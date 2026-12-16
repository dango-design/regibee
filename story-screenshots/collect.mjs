// Run after the screenshot tests. Gathers what would bring story-screenshots/baselines up
// to date into story-screenshots/new-baselines: the new picture of every story that had
// no baseline or differed from it, and a manifest.json that also names the
// baselines whose story is gone. `npm run screenshots:accept` applies that folder.
//
// Exits 1 when there is anything to accept, when a story failed for another
// reason, such as an error while rendering, or when a story the run had to
// take was never compared.

import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const reportFile = path.join(root, "test-results", "story-screenshots", "report.json");
const baselinesDir = path.join(here, "baselines");
const outDir = path.join(here, "new-baselines");

if (!existsSync(reportFile)) {
  console.error("No report at test-results/story-screenshots/report.json. Run npm run test:screenshots first.");
  process.exit(1);
}
const report = JSON.parse(readFileSync(reportFile, "utf8"));

// Every test in the report, whatever file or group it is in.
function allTests(suite) {
  const own = (suite.specs ?? []).flatMap((spec) => spec.tests.map((test) => ({ title: spec.title, test })));
  return own.concat((suite.suites ?? []).flatMap(allTests));
}
const tests = report.suites.flatMap(allTests);

// Each test's title is "<story title> / <story name>". Its story id, and so its
// baseline's file name, comes from storybook-static.
const index = JSON.parse(readFileSync(path.join(root, "storybook-static", "index.json"), "utf8"));
const stories = Object.values(index.entries).filter((entry) => entry.type === "story");
const titleOf = (entry) => `${entry.title} / ${entry.name}`;
const titles = new Map(stories.map((e) => [titleOf(e), `${e.id}.png`]));

// The stories this run had to take. select.mjs lists them on GitHub. With no
// list, or one with no `stories`, that's every story.
const selectionFile = path.join(root, "storybook-static", "story-selection.json");
const selection = existsSync(selectionFile) ? JSON.parse(readFileSync(selectionFile, "utf8")) : {};
const selected = new Set(selection.stories ?? stories.map((e) => e.id));

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const update = [];
const broken = [];
const flaky = [];
// Titles of the stories that were opened, and the baselines of those that
// turned out to opt out of screenshots.
const opened = new Set();
const optedOut = new Set();
let ran = 0;
for (const { title, test } of tests) {
  // A test that never started also has the status "skipped", but no results.
  if (!test.results.length) continue;
  opened.add(title);
  if (test.status === "skipped") {
    optedOut.add(titles.get(title));
    continue;
  }
  ran += 1;
  if (test.status === "expected") continue;
  // Differed on one try and matched on a later one.
  if (test.status === "flaky") {
    flaky.push(title);
    continue;
  }
  const result = test.results.at(-1);
  // Playwright attaches the new picture as "<story id>-actual.png" when the
  // baseline is missing or different.
  const actual = result?.attachments?.find((a) => a.name.endsWith("-actual.png") && a.path);
  if (!actual) {
    broken.push(title);
    continue;
  }
  // Playwright shortens a long name and adds a hash to it
  // ("components-missingdetailsn-34e5d-…-actual.png"), so take the file name
  // from the story id when the title is known.
  const file = titles.get(title) ?? actual.name.replace(/-actual\.png$/, ".png");
  cpSync(actual.path, path.join(outDir, file));
  update.push(file);
}

// Each selected story must have been opened. One can be missing when a machine
// stopped early, or when the two machines picked different stories and split
// them differently. Its picture was never compared, so the check fails.
const missing = stories.filter((e) => selected.has(e.id) && !opened.has(titleOf(e))).map(titleOf);
const complete = missing.length === 0;

// A baseline goes when Storybook no longer lists its story, or when the story
// was opened and opts out. A story this run left out is still in Storybook's
// list, so its baseline stays.
const listed = new Set(stories.map((e) => `${e.id}.png`));
const existing = existsSync(baselinesDir) ? readdirSync(baselinesDir).filter((f) => f.endsWith(".png")) : [];
const remove = complete ? existing.filter((file) => !listed.has(file) || optedOut.has(file)) : [];

// Stories with a baseline that this run didn't have to take.
const leftOut = existing.filter((file) => listed.has(file) && !selected.has(file.replace(/\.png$/, ""))).length;
const scope = !selection.stories
  ? `${ran} stories compared: every story${selection.every ? `, because ${selection.every}` : ""}.`
  : `${selected.size ? `${ran} stories compared: the ones this pull request can affect` : "No stories to compare: this pull request affects none"}. ` +
    `${leftOut} others have a picture and were left out, because nothing this pull request changes reaches them.`;

update.sort();
remove.sort();
writeFileSync(
  path.join(outDir, "manifest.json"),
  // reuse-result.sh reads `complete` and `broken` to decide whether a push
  // that only accepts these pictures needs the screenshots taken again.
  // `complete` means every story the run had to take was compared.
  JSON.stringify({ commit: process.env.SCREENSHOTS_COMMIT ?? null, complete, update, remove, broken }, null, 2) + "\n",
);

console.log(scope);
if (missing.length) console.log(`\n${missing.length} never compared:\n${missing.map((t) => `  ${t}`).join("\n")}`);
if (update.length) console.log(`\n${update.length} new or changed:\n${update.map((f) => `  ${f}`).join("\n")}`);
if (remove.length) console.log(`\n${remove.length} baselines with no story:\n${remove.map((f) => `  ${f}`).join("\n")}`);
if (broken.length) console.log(`\n${broken.length} failed without a picture:\n${broken.map((t) => `  ${t}`).join("\n")}`);
const passed = !update.length && !remove.length && !broken.length && complete;
if (passed && ran) console.log("Every story compared matches its baseline.");
if (flaky.length) console.log(`\n${flaky.length} matched only on the second try (unstable):\n${flaky.map((t) => `  ${t}`).join("\n")}`);

// On GitHub Actions, show the same on the run's summary page.
if (process.env.GITHUB_STEP_SUMMARY) {
  const list = (heading, items) => (items.length ? `\n**${items.length} ${heading}**\n\n${items.map((i) => `- \`${i}\``).join("\n")}\n` : "");
  const summary =
    `### Story screenshots\n\n${scope}\n` +
    (selection.files?.length
      ? `\n<details><summary>Story files it can affect: ${selection.files.length}</summary>\n\n${selection.files.map((f) => `- \`${f}\``).join("\n")}\n\n</details>\n`
      : "") +
    list("never compared. Run the check again", missing) +
    list("new or changed", update) +
    list("baselines with no story", remove) +
    list("failed without a picture", broken) +
    list("matched only on the second try (unstable, see the README)", flaky) +
    (update.length || remove.length
      ? "\nLook at the pictures with `npm run screenshots:view` on the branch, or in the `story-screenshots-report` artifact below. If the changes are meant, run `npm run screenshots:accept` on the branch, then commit and push.\n"
      : "") +
    (passed && ran ? "\nEvery story compared matches its baseline.\n" : "");
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
}
process.exit(passed ? 0 : 1);
