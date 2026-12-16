// Picks the stories a pull request's Story screenshots run has to take, and
// writes them to storybook-static/story-selection.json. stories.spec.ts takes
// only those, and collect.mjs checks that each one was taken. With no such
// file, as in a run on your own computer, every story is taken.
//
// Both GitHub machines run this after building Storybook with --stats-json. A
// pull request's checkout is GitHub's merge of the branch into main, so what
// it changes compared with its first parent, main, is everything the branch
// changed. Each run stands alone: it never relies on an earlier one.
//
// A story is taken when:
// - a file the branch changed reaches it through imports
//   (scripts/affected-stories.mjs), or
// - the branch changed, added or deleted its baseline.
//
// Every story is taken when the run isn't a pull request's, when a changed
// file can affect stories without being imported by them, such as a picture,
// a font or package.json, and when anything here fails.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();

const BASELINE = /^story-screenshots\/baselines\/(.+)\.png$/;

// Changed files that can affect any story. Keep in step with `matters` in
// reuse-result.sh, which decides whether a run takes pictures at all.
const affectsEveryStory = (file) =>
  // Pictures, fonts and CSS under src/. Stories reach them by address or
  // through a CSS @import, which the trace can't see.
  (file.startsWith("src/") && !/\.tsx?$/.test(file)) ||
  ["public/", ".storybook/", "story-screenshots/"].some((folder) => file.startsWith(folder)) ||
  [
    "package.json",
    "package-lock.json",
    "next.config.ts",
    "postcss.config.mjs",
    "tsconfig.json",
    "chromatic.config.json",
    "scripts/affected-stories.mjs",
    ".github/workflows/story-screenshots.yml",
  ].includes(file);

// { every: why }, or { stories: ids, files: story files }.
async function select() {
  if (process.env.GITHUB_EVENT_NAME !== "pull_request") return { every: "this run isn't for a pull request" };
  // Fails unless HEAD is a merge of two commits, and then every story is taken.
  git("rev-parse", "--verify", "HEAD^2");
  const changed = git("diff", "--name-only", "--no-renames", "-z", "HEAD^1", "HEAD")
    .split("\0")
    .filter((file) => file && !file.endsWith(".md"));

  const everyStory = changed.find((file) => !BASELINE.test(file) && affectsEveryStory(file));
  if (everyStory) return { every: `\`${everyStory}\` changed` };

  const { traceStories, untraceable } = await import("../scripts/affected-stories.mjs");
  const sources = changed.filter((file) => file.startsWith("src/"));
  const external = untraceable(sources);
  if (external) return { every: `\`${external}\` changed` };
  const traced = traceStories(sources);
  if (traced.every) return { every: traced.every };

  const index = JSON.parse(readFileSync("storybook-static/index.json", "utf8"));
  const stories = Object.values(index.entries).filter((entry) => entry.type === "story");
  const storyFile = (story) => story.importPath.replace(/^\.\//, "");
  const known = new Set(stories.map(storyFile));
  const unknown = traced.stories.find((file) => !known.has(file));
  if (unknown) return { every: `Storybook's list has no story from \`${unknown}\`` };

  const files = new Set(traced.stories);
  const baselines = new Set(changed.map((file) => BASELINE.exec(file)?.[1]).filter(Boolean));
  const taken = stories.filter((story) => files.has(storyFile(story)) || baselines.has(story.id));
  return { stories: taken.map((story) => story.id).sort(), files: [...new Set(taken.map(storyFile))].sort() };
}

let selection;
try {
  selection = await select();
} catch (error) {
  console.error(error);
  selection = { every: "finding the affected stories failed" };
}
writeFileSync("storybook-static/story-selection.json", `${JSON.stringify(selection, null, 2)}\n`);
console.log(
  selection.every
    ? `Taking every story: ${selection.every}.`
    : `Taking ${selection.stories.length} stories from ${selection.files.length} story files:\n${selection.files.join("\n")}`,
);
