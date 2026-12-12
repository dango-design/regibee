"use server";

// Stopping a list's Elfster sync from its manage page
// (src/components/elfster-sync.tsx). The extension's popup stops one wishlist
// at a time, through /api/extension/import/stop.

import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { isUuid } from "@/lib/extension";
import { isRegistryManager } from "@/lib/extension-server";
import { stopElfsterSyncs } from "@/lib/elfster-sync-server";

/** Stops keeping the list in sync with Elfster. Any of its managers can. */
export async function stopElfsterSync(registryId: string): Promise<{ error: string | null }> {
  if (!isUuid(registryId)) return { error: "List not found." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in again to stop syncing." };
  if (!(await isRegistryManager(user.id, registryId))) return { error: "You don't manage this list." };

  try {
    await stopElfsterSyncs(registryId);
  } catch (err) {
    console.error("[elfster] Stopping the sync failed:", err);
    return { error: "Couldn't stop syncing. Try again." };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { error: null };
}
