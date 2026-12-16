// Starts a new testing build for Android and iPhone when the app's native code
// has changed since the last one. EAS uploads it when it's done: Android to
// Google Play's internal testing track, iPhone to TestFlight.
//
// Over-the-air updates only reach builds whose native code matches (the
// runtime version, a fingerprint of the native code). So after a change to
// native code, testers need a new build. For each platform, this checks whether
// a testing build already exists for the current fingerprint, on EAS, and starts
// one only if there isn't. A build still running counts, so two merges in a
// row start one build. TestFlight builds stop opening after 90 days, so an
// iPhone build counts for only 75.
//
//   node scripts/testing-build.mjs                  # start the builds needed
//   node scripts/testing-build.mjs --dry-run        # only say which are needed
//   node scripts/testing-build.mjs --platform ios   # one platform only
//
// The Testing builds workflow (.github/workflows/mobile-build.yml) runs it on
// each merge to main. Run it from mobile/, signed in to EAS. See "Testing
// builds" in README.md.

import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";

const DAY = 24 * 60 * 60 * 1000;
const PLATFORMS = {
  android: { name: "Android", number: "version code", goesTo: "Play's internal testing track", maxAgeDays: Infinity },
  ios: { name: "iPhone", number: "build", goesTo: "TestFlight", maxAgeDays: 75 },
};

const { values: options } = parseArgs({
  options: { "dry-run": { type: "boolean", default: false }, platform: { type: "string" } },
});
if (options.platform && !Object.hasOwn(PLATFORMS, options.platform)) {
  throw new Error(`Unknown platform "${options.platform}". Use android or ios.`);
}
const platforms = options.platform ? [options.platform] : Object.keys(PLATFORMS);

// GitHub Actions has `eas` installed (expo/expo-github-action). On a computer,
// use the latest EAS CLI, as mobile/README.md does.
const eas = process.env.CI ? ["eas"] : ["npx", "--yes", "eas-cli@latest"];

function run(command, args) {
  return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
}

function buildIfNeeded(platform) {
  const { name, number, goesTo, maxAgeDays } = PLATFORMS[platform];

  const fingerprint = JSON.parse(run("npx", ["expo-updates", "fingerprint:generate", "--platform", platform])).hash;
  if (!/^[0-9a-f]{40}$/.test(fingerprint ?? "")) throw new Error(`Couldn't read the ${name} fingerprint: ${fingerprint}`);
  console.log(`${name} fingerprint: ${fingerprint}`);

  const builds = JSON.parse(
    run(eas[0], [
      ...eas.slice(1),
      "build:list",
      "--platform", platform,
      "--build-profile", "testing",
      "--fingerprint-hash", fingerprint,
      "--limit", "10",
      "--json",
      "--non-interactive",
    ]),
  );
  // A build that failed or was canceled doesn't count: testers never got it.
  const usable = builds.find(
    (build) =>
      !["ERRORED", "CANCELED"].includes(build.status) &&
      Date.now() - Date.parse(build.createdAt) < maxAgeDays * DAY,
  );

  if (usable) {
    console.log(
      `${name}: a testing build already has this native code: ${number} ${usable.appBuildVersion}, ${usable.status.toLowerCase()}, from ${String(usable.gitCommitHash).slice(0, 7)}. No new build needed.`,
    );
    return;
  }

  if (options["dry-run"]) {
    console.log(`${name}: no current testing build has this native code. A new build is needed.`);
    return;
  }

  console.log(`${name}: no current testing build has this native code. Starting one, uploaded to ${goesTo}.`);
  execFileSync(
    eas[0],
    [...eas.slice(1), "build", "--platform", platform, "--profile", "testing", "--auto-submit", "--non-interactive", "--no-wait"],
    { stdio: "inherit" },
  );
}

// A problem on one platform, such as an expired Apple certificate, doesn't stop
// the other's build. The run still fails, so someone sees it.
for (const platform of platforms) {
  try {
    buildIfNeeded(platform);
  } catch (error) {
    console.error(`${PLATFORMS[platform].name}: ${error.message}`);
    process.exitCode = 1;
  }
}
