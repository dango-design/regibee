// When the app shows the What's new screen (src/app/whats-new.tsx). It's the
// website's What's new box (src/components/whats-new-popup.tsx), with the same
// updates and rules from @shared/whats-new.
//
// Home opens the screen once, when the signed-in account has updates it hasn't
// seen. Closing it saves the newest update's date on the phone, for that
// account, so it stays closed until a newer update comes in an app update.
// Like the website, updates from the day the account was made or earlier
// don't count, so a new account sees nothing. The demo has no account and
// never sees it.

import { router, useFocusEffect, useNavigation } from "expo-router";
import { useCallback } from "react";

import { appUpdates, newestUpdateDate, UPDATES, unseenUpdates, type Update } from "@shared/whats-new";

import { useSession } from "@/lib/auth";
import { kvStorage } from "@/lib/kv-storage";

/** Every update the app shows, in its own words. */
export const APP_UPDATES = appUpdates(UPDATES);

const NEWEST = newestUpdateDate(APP_UPDATES);

/** The newest update date the account closed the screen on, kept per account like my-gifts.ts. */
function seenKey(userId: string) {
  return `whats-new-seen:${userId}`;
}

/** Saves that the account has seen every update the app has now. */
export function markWhatsNewSeen(userId: string) {
  if (!NEWEST) return;
  kvStorage.setItem(seenKey(userId), NEWEST).catch(() => {});
}

// The updates the screen opens with. Home sets them just before opening it.
let pending: Update[] | null = null;
// Checked once per launch for each account, so going back to Home doesn't
// read storage again or open the screen twice.
const checked = new Set<string>();

/** The updates for the screen to show: the unseen ones Home found, or else all of them. */
export function takeWhatsNew(): Update[] {
  const updates = pending ?? APP_UPDATES;
  pending = null;
  return updates;
}

async function unseenFor(userId: string, joinedAt: string | null): Promise<Update[]> {
  const seen = await kvStorage.getItem(seenKey(userId)).catch(() => null);
  const unseen = unseenUpdates(APP_UPDATES, seen, joinedAt);
  // Nothing to catch up on, as for a new account: remember the newest now, so
  // the next update is the first one it sees.
  if (unseen.length === 0 && NEWEST && seen !== NEWEST) markWhatsNewSeen(userId);
  return unseen;
}

/** Opens What's new from Home, once, when the signed-in account has unseen updates. */
export function useWhatsNew() {
  const { session } = useSession();
  const navigation = useNavigation();
  const userId = session?.user.id;
  const joinedAt = session?.user.created_at ?? null;

  useFocusEffect(
    useCallback(() => {
      if (!userId || checked.has(userId)) return;
      checked.add(userId);
      let active = true;
      unseenFor(userId, joinedAt).then((unseen) => {
        // Not over another screen that opened meanwhile, such as a share or a
        // tapped notification. It tries again when Home shows next.
        if (!active || unseen.length === 0 || !navigation.isFocused()) {
          if (unseen.length > 0) checked.delete(userId);
          return;
        }
        pending = unseen;
        router.push("/whats-new");
      });
      return () => {
        active = false;
      };
    }, [userId, joinedAt, navigation])
  );
}
