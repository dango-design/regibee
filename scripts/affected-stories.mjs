// Finds the story files a change can affect. Two checks use it:
// scripts/chromatic-branch-stories.mjs (Chromatic) and
// story-screenshots/select.mjs (Story screenshots).
//
// It runs Chromatic's `trace` command, the one TurboSnap uses, which follows
// imports from a changed file up to the stories. The command only reads
// storybook-static/preview-stats.json. It needs no token, makes no request and
// takes no snapshot, so it works while Chromatic is paused.
//
// Build Storybook first: `npm run build-storybook -- --stats-json`.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

export const CONFIG = "chromatic.config.json";
export const config = JSON.parse(readFileSync(CONFIG, "utf8"));
export const matches = (file, globs = []) => globs.some((glob) => path.matchesGlob(file, glob));

// The first file here that every story can depend on, in a way `trace` can't
// follow to particular stories.
export const untraceable = (files) =>
  files.find(
    (file) => /(^|\/)package(-lock)?\.json$/.test(file) || file === CONFIG || file.startsWith(".storybook/") || matches(file, config.externals),
  );

// The story files that use any of these files under src/: { stories }. When
// that can't be told, { every } says why, and every story counts as affected.
//
// A file the built Storybook doesn't hold traces to no stories, and `trace`
// doesn't say so. That is right for a server page. It is wrong for a file
// loaded without an import, such as a font, so the caller checks for those.
export function traceStories(files) {
  if (!files.length) return { stories: [] };
  const trace = spawnSync(
    "npx",
    ["chromatic", "trace", "--mode", "compact", ...config.untraced.flatMap((glob) => ["--untraced", glob]), ...files],
    { encoding: "utf8" },
  );
  const output = `${trace.stdout}${trace.stderr}`;
  console.log(output);
  // It prints this for a file .storybook/preview.ts imports, such as globals.css.
  if (output.includes("TurboSnap disabled")) return { every: "a file every story uses changed" };
  const stories = trace.status === 0 && storiesInTrace(output, readBundles());
  return stories ? { stories } : { every: "the trace failed" };
}

// The files in each bundle of the built Storybook, in the order `trace` reads
// them. Webpack bundles a story file with the files only it imports.
const readBundles = () =>
  JSON.parse(readFileSync("storybook-static/preview-stats.json", "utf8"))
    .modules.filter((module) => module.modules?.length)
    .map((module) => module.modules.map((file) => file.name.replace(/^\.\//, "")));

// The story files in what `trace --mode compact` printed, or null when a line
// can't be matched to one. Missing a story is worse than taking them all.
//
// It prints one line per story file: "— src/components/x.stories.tsx", or for a
// bundle, its first file: "— src/components/x.stories.tsx + 3 modules". The
// first file isn't always the story file. Since Storybook 10.6 the Flow canvas
// is "— node_modules/storybook/dist/_browser-chunks/chunk-….js + 5 modules". So
// each line is looked up in `bundles`, and one with no story file gives null.
export function storiesInTrace(output, bundles) {
  const count = output.match(/Traced \d+ changed files? to (\d+) potentially affected story file/)?.[1];
  const lines = [...output.matchAll(/^— (.+?)(?: \+ \d+ modules?)?$/gm)].map((match) => match[1]);
  if (Number(count) !== lines.length) return null;
  const found = lines.map((file) =>
    [file, ...bundles.filter((bundle) => bundle[0] === file).flat()].filter((name) => /\.stories\.tsx?$/.test(name)),
  );
  return found.every((stories) => stories.length) ? [...new Set(found.flat())] : null;
}
