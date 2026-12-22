import assert from "node:assert/strict";
import { test } from "node:test";
import { storiesInTrace } from "./affected-stories.mjs";

const CHUNK = "node_modules/storybook/dist/_browser-chunks/chunk-NULBREPZ.js";
// As in storybook-static/preview-stats.json.
const bundles = [
  ["src/components/support/support-views.stories.tsx", "src/components/support/support-views.tsx"],
  [
    CHUNK,
    "src/stories/flows/flows.stories.tsx",
    "src/stories/flows/flow-canvas.tsx",
    "src/stories/flows/flow-graph.ts",
    "src/stories/flows/flows.ts",
    "node_modules/lucide-react/dist/esm/icons/mouse-pointer-click.js",
  ],
  ["node_modules/storybook/dist/csf/index.js", "node_modules/storybook/dist/csf/csf-utils.js"],
];

/** What `npx chromatic trace --mode compact` prints. */
const printed = (count: number, lines: string[]) =>
  [
    `ℹ Traced 8 changed files to ${count} potentially affected story ${count === 1 ? "file" : "files"}:`,
    ...lines.map((line) => `— ${line}`),
    "Set --trace-changed to 'expanded' to reveal underlying modules.",
    "",
  ].join("\n");

test("reads one story file from each line", () => {
  const output = printed(2, [
    "src/components/event-manage-view.stories.tsx",
    "src/components/support/support-views.stories.tsx + 14 modules",
  ]);
  assert.deepEqual(storiesInTrace(output, bundles), [
    "src/components/event-manage-view.stories.tsx",
    "src/components/support/support-views.stories.tsx",
  ]);
  assert.deepEqual(storiesInTrace(printed(1, ["src/components/badge.stories.ts"]), bundles), ["src/components/badge.stories.ts"]);
  assert.deepEqual(storiesInTrace(printed(0, []), bundles), []);
});

// Printed on pull request 864, after the upgrade to Storybook 10.6.
test("finds the story file in a bundle named after one of Storybook's own files", () => {
  const output = printed(5, [
    "src/components/event-manage-view.stories.tsx",
    "src/components/whats-new-popup.stories.tsx + 3 modules",
    "src/app/demo/_components/demo-event-host.stories.tsx + 2 modules",
    "src/components/support/support-views.stories.tsx + 14 modules",
    `${CHUNK} + 5 modules`,
  ]);
  assert.deepEqual(storiesInTrace(output, bundles), [
    "src/components/event-manage-view.stories.tsx",
    "src/components/whats-new-popup.stories.tsx",
    "src/app/demo/_components/demo-event-host.stories.tsx",
    "src/components/support/support-views.stories.tsx",
    "src/stories/flows/flows.stories.tsx",
  ]);
});

test("gives nothing when a line can't be matched to a story file", () => {
  const story = "src/components/event-manage-view.stories.tsx";
  // Not in the built Storybook, and a bundle with no story in it.
  assert.equal(storiesInTrace(printed(2, [story, "src/components/event-manage-view.tsx + 2 modules"]), bundles), null);
  assert.equal(storiesInTrace(printed(2, [story, "node_modules/storybook/dist/csf/index.js + 1 modules"]), bundles), null);
});

test("gives nothing when the count doesn't match the lines, or there is no count", () => {
  const story = "src/components/event-manage-view.stories.tsx";
  assert.equal(storiesInTrace(printed(2, [story]), bundles), null);
  assert.equal(storiesInTrace(`— ${story}`, bundles), null);
  assert.equal(storiesInTrace("", bundles), null);
});
