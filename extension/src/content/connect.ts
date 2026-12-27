// Runs on regibee.com. On the Connect page it passes the session the page
// created to the background worker, and tells the page how that went. It
// loads on every Regibee page so it's already there when the site moves to
// the Connect page without a full load, as it does after signing in. On any
// Regibee page it also reads a store product link for the add and edit item
// dialogs, and for a list's page it syncs the list's Elfster wishlist and
// reads what's been bought from the owner's Amazon registry.

import {
  CONNECT_PATH,
  EXTENSION_SOURCE,
  isPageMessage,
  type ExtensionFeature,
  type ExtensionMessage,
  type ReadProduct,
} from "@/lib/extension";
import { VERSION } from "../config";
import { ask } from "../messages";

type WithoutSource<T> = T extends unknown ? Omit<T, "source"> : never;

const FEATURES: ExtensionFeature[] = ["read-product", "sync-elfster", "read-store-purchases"];

function tell(message: WithoutSource<ExtensionMessage>) {
  window.postMessage({ source: EXTENSION_SOURCE, ...message }, location.origin);
}

window.addEventListener("message", async (event) => {
  // Only the page itself, never another frame or site.
  if (event.source !== window || event.origin !== location.origin) return;
  if (!isPageMessage(event.data)) return;
  const message = event.data;

  if (message.type === "hello") {
    tell({ type: "ready", version: VERSION, features: FEATURES });
    return;
  }
  if (message.type === "read-product") {
    if (typeof message.id !== "string" || typeof message.url !== "string") return;
    const result = await ask<ReadProduct | null>({ type: "read-product", url: message.url });
    tell(
      result.ok
        ? { type: "product", id: message.id, product: result.data }
        : { type: "product", id: message.id, product: null, error: result.error }
    );
    return;
  }
  if (message.type === "can-sync-elfster" || message.type === "sync-elfster") {
    const { id, registryId, wishlistId } = message;
    if (typeof id !== "string" || typeof registryId !== "string" || typeof wishlistId !== "string") return;
    if (message.type === "can-sync-elfster") {
      const result = await ask<boolean>({ type: "can-sync-elfster", registryId, wishlistId });
      tell({ type: "elfster-sync-ready", id, ready: result.ok && result.data === true });
    } else {
      const result = await ask<boolean>({ type: "sync-elfster", registryId, wishlistId });
      tell({ type: "elfster-synced", id, synced: result.ok && result.data === true });
    }
    return;
  }
  if (message.type === "can-read-store-purchases" || message.type === "read-store-purchases") {
    const { id, registryId, storeRegistryId } = message;
    if (typeof id !== "string" || typeof registryId !== "string" || typeof storeRegistryId !== "string") return;
    const result = await ask<boolean>({ type: message.type, registryId, storeRegistryId });
    const yes = result.ok && result.data === true;
    if (message.type === "can-read-store-purchases") tell({ type: "store-purchases-ready", id, ready: yes });
    else tell({ type: "store-purchases-read", id, saved: yes });
    return;
  }
  // Sessions and cancels come only from the Connect page.
  if (location.pathname !== CONNECT_PATH) return;
  if (message.type === "connect") {
    const result = await ask({ type: "connect-session", session: message.session });
    if (result.ok) tell({ type: "connected" });
    else tell({ type: "connect-failed", error: "The extension couldn't save the connection. Try again." });
  } else if (message.type === "cancel") {
    await ask({ type: "connect-cancel" });
  }
});

// The Connect page also says hello when it opens, which covers arriving there later.
if (location.pathname === CONNECT_PATH) tell({ type: "ready", version: VERSION, features: FEATURES });
