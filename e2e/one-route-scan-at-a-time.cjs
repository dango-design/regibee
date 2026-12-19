// Keeps the tests' dev server from losing pages when it starts.
//
// `next dev` lists the site's pages by scanning src/app, and scans again each
// time its file watcher (Watchpack) reports more files. Next.js 16.1 doesn't
// wait for one scan to finish before it starts the next. While the server
// starts, the first scan can see only the folders read so far. If it finishes
// after the full one, its short list replaces the full list, and every page it
// missed answers 404 until the server stops. On GitHub that was /dashboard and
// every page four or more folders deep in src/app (December 2026).
//
// This runs the scans one at a time. Reports that come in during a scan start
// one more when it ends, so the last scan always sees every file. Next.js made
// the same change in https://github.com/vercel/next.js/pull/102735.
//
// playwright.config.ts loads this into the tests' server only. Delete it, and
// the NODE_OPTIONS line there, once the site is on a Next.js release with that
// change (16.6, going by its canary releases).

const Watchpack = require("next/dist/compiled/watchpack");

function oneAtATime(scan) {
  let running = false;
  let again = false;
  return async function run(...args) {
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      await scan.apply(this, args);
    } finally {
      running = false;
      if (again) {
        again = false;
        void run.apply(this, args);
      }
    }
  };
}

const { on } = Watchpack.prototype;
Watchpack.prototype.on = function (event, listener) {
  return on.call(this, event, event === "aggregated" ? oneAtATime(listener) : listener);
};
