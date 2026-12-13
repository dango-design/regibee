// Picks the story files Chromatic should snapshot on a pull request's branch,
// for .github/workflows/chromatic.yml. See "TurboSnap" in
// .claude/rules/visual-tests.md.
//
// TurboSnap compares a branch with the last builds before it. `main` has one
// build a day, so a branch that is up to date with `main` was also charged for
// everything merged since that build, usually most of the stories. This lists
// only the files the branch itself changed, and traces them with Chromatic's
// own `trace` command, the one TurboSnap uses.
//
// Build Storybook first: `npm run build-storybook -- --stats-json`. Then run
// `node scripts/chromatic-branch-stories.mjs [commit of the branch's last build]`.
//
// It sets two outputs for the workflow:
//   skip=true      no snapshotted story uses what the branch changed
//   config=<path>  the config file for Chromatic. chromatic.config.json, which
//                  turns on normal TurboSnap, when a change can't be traced to
//                  stories: shared CSS, .storybook/ or package.json.
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const CONFIG = "chromatic.config.json";
const config = JSON.parse(readFileSync(CONFIG, "utf8"));
const matches = (file, globs = []) => globs.some((glob) => path.matchesGlob(file, glob));
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const changedSince = (commit) => git("diff", "--name-only", "--no-renames", commit, "HEAD").split("\n").filter(Boolean);

function finish(message, outputs) {
  console.log(message);
  const { GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${message}\n`);
  for (const [name, value] of Object.entries(outputs)) {
    console.log(`${name}=${value}`);
    if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `${name}=${value}\n`);
  }
  process.exit(0);
}
const useTurboSnap = (why) => finish(`Using normal TurboSnap: ${why}.`, { config: CONFIG });

let files = changedSince(git("merge-base", "origin/main", "HEAD"));

// The branch's last build already tested what it had then. A commit that was
// rebased away says nothing, so then test all of the branch's changes.
const lastBuild = process.argv[2];
if (lastBuild && spawnSync("git", ["merge-base", "--is-ancestor", lastBuild, "HEAD"]).status === 0) {
  const sinceLastBuild = new Set(changedSince(lastBuild));
  files = files.filter((file) => sinceLastBuild.has(file));
}

files = files.filter((file) => !matches(file, config.untraced));
const untraceable = files.find(
  (file) => /(^|\/)package(-lock)?\.json$/.test(file) || file === CONFIG || file.startsWith(".storybook/") || matches(file, config.externals),
);
if (untraceable) useTurboSnap(`${untraceable} changed`);

files = files.filter((file) => file.startsWith("src/"));
let stories = [];
if (files.length) {
  const trace = spawnSync(
    "npx",
    ["chromatic", "trace", "--mode", "compact", ...config.untraced.flatMap((glob) => ["--untraced", glob]), ...files],
    { encoding: "utf8" },
  );
  const output = `${trace.stdout}${trace.stderr}`;
  console.log(output);
  // It prints this for a file .storybook/preview.ts imports, such as globals.css.
  if (output.includes("TurboSnap disabled")) useTurboSnap("a file every story uses changed");
  const found = output.match(/Traced \d+ changed files? to (\d+) potentially affected story file/);
  // One per line: "— src/components/x.stories.tsx + 3 modules"
  stories = [...output.matchAll(/^— (.+?\.stories\.tsx?)(?: \+ \d+ modules?)?$/gm)].map((match) => match[1]);
  if (trace.status !== 0 || Number(found?.[1]) !== stories.length) useTurboSnap("the trace failed");
}

// Most story files have no story Chromatic snapshots.
const snapshotted = stories.filter((file) => /disableSnapshot:\s*false/.test(readFileSync(file, "utf8")));
if (!snapshotted.length) finish("No Chromatic build: no story it snapshots uses what this branch changed.", { skip: "true" });

const branchConfig = path.join(process.env.RUNNER_TEMP ?? tmpdir(), "chromatic-branch.config.json");
writeFileSync(
  branchConfig,
  JSON.stringify({
    projectId: config.projectId,
    // Chromatic reads these as globs, so escape folders like (protected) and [slug].
    onlyStoryFiles: snapshotted.map((file) => file.replace(/[$()*+?[\]^]/g, String.raw`\$&`)),
  }),
);
finish(`Chromatic tests the stories this branch affects:\n${snapshotted.map((file) => `- ${file}`).join("\n")}`, { config: branchConfig });
