// The web build (used only to preview screens) has no push notifications:
// they exist only on iPhone and Android. expo-notifications throws on web as
// soon as a screen calls its hooks, so this file replaces notifications.ts
// there with versions that do nothing. Keep its exports the same as that file's.

import type * as Native from "./notifications";

export const PUSH_SUPPORTED: typeof Native.PUSH_SUPPORTED = false;

export const registerAfterSignIn: typeof Native.registerAfterSignIn = async () => {};

export const forgetThisPhone: typeof Native.forgetThisPhone = async () => {};

export const useNotificationsSwitch: typeof Native.useNotificationsSwitch = () => ({
  on: false,
  busy: false,
  change: async () => {},
});

export const useOpenTappedNotification: typeof Native.useOpenTappedNotification = () => {};
