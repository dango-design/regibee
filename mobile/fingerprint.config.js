// What decides whether an over-the-air update fits an installed build. The
// runtime version is a fingerprint of the native code (runtimeVersion in
// app.config.ts). Four things are left out of it, so they don't strand
// installed builds:
//
// - The commit and latest pull request that scripts/build-info.js puts in the
//   config's `extra`. They change with every commit, not the native code, and
//   no update would ever match a build from an earlier commit.
// - The product reader that app.config.ts gives expo-share-intent as
//   `preprocessorInjectJS`. It is native code only in the iPhone share
//   extension, which reads a page shared from Safari. Every edit to the reader
//   used to change the fingerprint on both platforms, so Android testers needed
//   a new build for a change their phones don't run natively. The fingerprint
//   hashes the app config once for both platforms and can't leave it out for
//   Android only. So an iPhone build keeps the reader it was built with for
//   Safari shares until the next native change. Pasted links and shares from
//   other apps use the app's own copy of the reader, which updates over the air.
// - Whether google-services.json (Firebase's config for Android push) is in
//   mobile/. It isn't in the repo: EAS builds copy it in, and the GitHub runner
//   that publishes updates doesn't have it. If the fingerprint counted it, no
//   update would ever match a build. So the fingerprint leaves the file out and
//   always counts the app config as naming it, whether it's there or not.
//   Builds made before Firebase was set up have a different fingerprint, so
//   updates don't reach them. A change to the file's contents needs a new
//   build by hand, since it doesn't change the fingerprint.
// - The "test" script in package.json. The fingerprint counts every npm script,
//   in case a build runs it. No build runs the tests. Adding the script would
//   otherwise have cut off every build installed before it.
//
// Expo's default skips stay. To check that a change doesn't touch the native
// code, compare `npx expo-updates fingerprint:generate --platform android`
// before and after.

const { DEFAULT_SOURCE_SKIPS, SourceSkips } = require("expo/fingerprint");

const READER_PLACEHOLDER = "product reader: left out of the fingerprint (fingerprint.config.js)";
const GOOGLE_SERVICES_FILE = "./google-services.json";

/**
 * The app config as the fingerprint hashes it: without the product reader, and
 * always naming google-services.json.
 */
function forFingerprint(contents) {
  let config;
  try {
    config = JSON.parse(contents);
  } catch {
    return contents;
  }
  for (const plugin of config.plugins ?? []) {
    if (Array.isArray(plugin) && plugin[0] === "expo-share-intent" && plugin[1]?.preprocessorInjectJS) {
      plugin[1].preprocessorInjectJS = READER_PLACEHOLDER;
    }
  }
  if (config.android) {
    // Deleted first, so the key lands in the same place either way.
    delete config.android.googleServicesFile;
    config.android.googleServicesFile = GOOGLE_SERVICES_FILE;
  }
  return JSON.stringify(config);
}

/** package.json's scripts as the fingerprint hashes them: without the tests. */
function scriptsForFingerprint(contents) {
  const scripts = JSON.parse(contents);
  delete scripts.test;
  return JSON.stringify(scripts);
}

/** @type {import('expo/fingerprint').Config} */
module.exports = {
  sourceSkips: DEFAULT_SOURCE_SKIPS | SourceSkips.ExpoConfigExtraSection,
  ignorePaths: ["scripts/build-info.js", "google-services.json"],
  fileHookTransform(source, chunk) {
    if (source.type === "contents" && source.id === "expoConfig" && typeof chunk === "string") {
      return forFingerprint(chunk);
    }
    if (source.type === "contents" && source.id === "packageJson:scripts" && typeof chunk === "string") {
      return scriptsForFingerprint(chunk);
    }
    return chunk;
  },
};
