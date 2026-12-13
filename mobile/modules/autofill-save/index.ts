// Asks Android to offer to save the login someone just typed.
//
// On Android, a password manager offers that when the app's autofill session
// ends. It ends when the app's activity stops, or when the app calls
// AutofillManager.commit(). This app has one activity that stays open, so
// leaving the sign-in screen doesn't end the session, and the offer showed up
// only once the app went to the background, or never. This is the commit().
// Background: react-native-screens issue 3130.
//
// On iPhone the system offers by itself, so this does nothing there. It also
// does nothing on an Android build from before this module.

import { requireOptionalNativeModule } from "expo";

const native = requireOptionalNativeModule<{ commit: () => Promise<void> }>("AutofillSave");

/** Call it after a sign-in or sign-up went through, never after one that failed. */
export function offerToSavePassword(): void {
  // Saving a password is extra, so a failure here never shows.
  native?.commit().catch(() => {});
}
