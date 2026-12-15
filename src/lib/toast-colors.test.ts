import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The toasts once used color names the site's theme didn't have, which left
// every toast with no background and no border.
test("every color a toast uses is in the theme", () => {
  const toaster = readFileSync(new URL("../components/ui/sonner.tsx", import.meta.url), "utf8");
  const theme = readFileSync(new URL("../styles/theme.css", import.meta.url), "utf8");
  const names = [...toaster.matchAll(/"--normal-[a-z]+": "var\((--[\w-]+)\)"/g)].map((match) => match[1]);
  assert.equal(names.length, 3);
  for (const name of names) assert.ok(theme.includes(`${name}:`), `${name} isn't in src/styles/theme.css`);
});
