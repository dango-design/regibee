// Over-the-air updates (expo-updates) on builds that get them.
//
// By default the app checks for an update only when it starts from closed,
// downloads it in the background, and runs it on the start after that. Phones
// keep the app open in the background for days, so updates reached people
// late. So the app also checks when it comes back to the front (at most every
// 10 minutes), and Home shows a banner with a Restart button once an update
// has downloaded (src/components/ota-update-notice.tsx). The app still opens
// straight away on the version it has.
//
// Only on the `preview` channel (preview and testing builds), never while
// developing.

import * as Updates from "expo-updates";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";

export const getsUpdates = !__DEV__ && Updates.isEnabled && Platform.OS !== "web" && Updates.channel === "preview";

const RECHECK_MS = 10 * 60 * 1000;

let inFlight: Promise<void> | null = null;

/** Checks for a newer update and downloads it. Errors show in Account › This version. */
function checkAndFetch(): Promise<void> {
  inFlight ??= (async () => {
    try {
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable || result.isRollBackToEmbedded) await Updates.fetchUpdateAsync();
    } catch {
      // useUpdates() keeps checkError and downloadError for the Account screen.
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** Checks again when the app comes back to the front. Call once, in the root layout. */
export function useOtaUpdateChecks() {
  useEffect(() => {
    if (!getsUpdates) return;
    // The app's own check at start counts as the first one.
    let lastCheck = Date.now();
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active" || Date.now() - lastCheck < RECHECK_MS) return;
      lastCheck = Date.now();
      void checkAndFetch();
    });
    return () => sub.remove();
  }, []);
}

/** Restarts the app into the downloaded update. */
export function restartIntoUpdate(): Promise<void> {
  return Updates.reloadAsync();
}
