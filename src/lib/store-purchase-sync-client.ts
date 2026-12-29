// Asks the browser extension to read what's been bought from the owner's
// Amazon registry, for the list's page (src/components/store-purchase-sync.tsx).
// Browser only. The extension sends the counts straight to the server. The
// page only learns whether they were saved.

import { extensionFeatures, sendToExtension, waitForExtension } from "@/lib/extension-page";

const READY_TIMEOUT_MS = 3000;
// Another read may go first, and a long registry takes a few requests.
const READ_TIMEOUT_MS = 90_000;

/** Whether the extension is installed, connected and hasn't read this registry in the last hour. */
export async function extensionCanReadStore(registryId: string, storeRegistryId: string): Promise<boolean> {
  const features = await extensionFeatures();
  if (!features?.includes("read-store-purchases")) return false;
  const id = crypto.randomUUID();
  const answer = waitForExtension(
    (m) => (m.type === "store-purchases-ready" && m.id === id ? m.ready : undefined),
    READY_TIMEOUT_MS,
  );
  sendToExtension({ type: "can-read-store-purchases", id, registryId, storeRegistryId });
  return (await answer) === true;
}

/** Has the extension read the registry. True when the counts were saved. */
export async function readStoreWithExtension(registryId: string, storeRegistryId: string): Promise<boolean> {
  const id = crypto.randomUUID();
  const answer = waitForExtension(
    (m) => (m.type === "store-purchases-read" && m.id === id ? m.saved : undefined),
    READ_TIMEOUT_MS,
  );
  sendToExtension({ type: "read-store-purchases", id, registryId, storeRegistryId });
  return (await answer) === true;
}
