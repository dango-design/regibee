import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { authenticateExtension, isRegistryManager, jsonError, readJson } from "@/lib/extension-server";
import { isUuid } from "@/lib/extension";
import {
  isAmazonRegistryId,
  MAX_STORE_PURCHASES,
  parseStorePurchase,
  type StorePurchasesResponse,
} from "@/lib/store-purchases";
import { saveStorePurchases } from "@/lib/store-purchases-server";

// POST { registryId, storeRegistryId, items } → saves how many of each item
// have been bought from the manager's Amazon registry. The answer never says
// what was saved: the list may hide its gifts from this manager.
export async function POST(request: Request) {
  const auth = await authenticateExtension(request);
  if (auth.response) return auth.response;

  const body = await readJson(request);
  const registryId = body?.registryId;
  const storeRegistryId = body?.storeRegistryId;
  const rawItems = body?.items;
  if (
    !isUuid(registryId) ||
    !isAmazonRegistryId(storeRegistryId) ||
    !Array.isArray(rawItems) ||
    rawItems.length > MAX_STORE_PURCHASES
  ) {
    return jsonError("Invalid request", 400);
  }
  if (!(await isRegistryManager(auth.user.id, registryId))) {
    return jsonError("You don't manage that registry.", 403);
  }

  try {
    await saveStorePurchases(
      registryId,
      storeRegistryId,
      rawItems.map(parseStorePurchase).filter((item) => item !== null),
    );
  } catch (err) {
    console.error("[extension] Saving store purchases failed:", err);
    return jsonError("Couldn't save what's been bought.", 500);
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  const response: StorePurchasesResponse = { saved: true };
  return NextResponse.json(response);
}
