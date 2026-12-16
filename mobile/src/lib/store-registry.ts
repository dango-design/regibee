// Opening the owner's own registry at a store, which needs them signed in to
// that store.

import * as WebBrowser from "expo-web-browser";
import { Linking, Platform } from "react-native";

/**
 * Opens the owner's store registry. On an iPhone, the in-app browser doesn't
 * share Safari's sign-ins, so the store would ask them to sign in again: this
 * opens their own browser, or the store's app. On Android, the in-app browser
 * is their own, sign-ins and all.
 */
export async function openStoreRegistry(url: string): Promise<void> {
  if (Platform.OS === "ios") {
    const opened = await Linking.openURL(url).then(
      () => true,
      () => false,
    );
    if (opened) return;
  }
  await WebBrowser.openBrowserAsync(url).catch(() => {});
}
