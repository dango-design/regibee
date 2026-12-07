// Firebase's config for Android push notifications, for app.config.ts. It
// isn't in the repo. EAS keeps it as the GOOGLE_SERVICES_JSON file variable,
// and scripts/copy-google-services.mjs copies it into mobile/ before each
// build. For a local build, download it from the Firebase console (project
// regibee, app com.regibee.app) into mobile/. Without it, the app builds and
// runs with no notifications on Android.

const { existsSync } = require("node:fs");
const { join } = require("node:path");

/** "./google-services.json" when the file is in mobile/, otherwise undefined. */
function googleServicesFile() {
  return existsSync(join(__dirname, "..", "google-services.json")) ? "./google-services.json" : undefined;
}

module.exports = { googleServicesFile };
