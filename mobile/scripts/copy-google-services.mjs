// Copies Firebase's config for Android push notifications into mobile/ on an
// EAS build. EAS keeps it as the GOOGLE_SERVICES_JSON file variable, and
// writes it to a temporary file whose path is in that variable. package.json
// runs this as eas-build-pre-install, before app.config.ts is read.
//
// The file stays at the same path on every build, so the app config always
// names ./google-services.json and never a temporary path.
// fingerprint.config.js explains why that matters.
import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = process.env.GOOGLE_SERVICES_JSON;
if (source) {
  copyFileSync(source, fileURLToPath(new URL("../google-services.json", import.meta.url)));
  console.log("Copied google-services.json from the GOOGLE_SERVICES_JSON variable.");
} else {
  console.log("GOOGLE_SERVICES_JSON isn't set, so this build has no Android push notifications.");
}
