import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { authenticateExtension, isRegistryManager, jsonError, readJson } from "@/lib/extension-server";
import { isUuid, itemMatchKey, parseProductItem, type AddProductResponse } from "@/lib/extension";
import { LINK_COLUMNS, loadListItems, type LinkRow } from "@/lib/list-items";
import { storeDomain, track } from "@/lib/analytics-server";

// POST { registryId, item } → adds one item from a product page, with the
// add-item dialog's fields. An item already on the registry comes back as
// `duplicate` instead of being added twice.
export async function POST(request: Request) {
  const auth = await authenticateExtension(request);
  if (auth.response) return auth.response;
  const { user, supabase } = auth;

  const body = await readJson(request);
  const registryId = body?.registryId;
  const item = parseProductItem(body?.item);
  if (!isUuid(registryId)) return jsonError("Invalid request", 400);
  if (!item) return jsonError("The item needs a name and a link.", 400);
  if (!(await isRegistryManager(user.id, registryId))) {
    return jsonError("You don't manage that registry.", 403);
  }

  const [{ data: existingItems, error: readError }, category] = await Promise.all([
    // Items placed on this list from the owner's other lists count too
    // (src/lib/list-items.ts). The manager check above has passed.
    loadListItems<LinkRow>(registryId, LINK_COLUMNS).then(
      (data) => ({ data, error: null }),
      (error: unknown) => ({ data: null, error }),
    ),
    // The category has to belong to this registry, not just any registry the user manages.
    item.categoryId
      ? supabase.from("categories").select("id").eq("id", item.categoryId).eq("registry_id", registryId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (readError) return jsonError("Couldn't read the registry.", 500);
  if (item.categoryId && !category.data) return jsonError("That category isn't on this registry.", 400);

  const duplicate = (existingItems ?? []).find((row) => itemMatchKey(row.external_url as string | null) === item.key);
  if (duplicate) {
    const response: AddProductResponse = { duplicate: { id: duplicate.id as string, title: duplicate.title as string } };
    return NextResponse.json(response);
  }

  const { data: inserted, error } = await supabase
    .from("registry_items")
    .insert({
      registry_id: registryId,
      category_id: item.categoryId,
      title: item.title,
      external_url: item.url,
      image_url: item.imageUrl,
      price: item.price,
      quantity_needed: item.quantity,
      // What the owner bought counts as given, as in the site's add-item dialog.
      quantity_fulfilled: item.isParentPurchased ? item.quantity : 0,
      is_parent_purchased: item.isParentPurchased === true,
      is_essential: item.isEssential,
      is_open_to_used: item.isOpenToUsed,
      minimum_condition: item.minimumCondition,
      notes: item.notes,
      // Older versions of the extension don't send one. Leave the column out
      // then, so this still works before the migration that adds it has run.
      ...(item.gtin ? { gtin: item.gtin } : {}),
    })
    .select("id, title")
    .single();
  if (error || !inserted) return jsonError("Couldn't add the item.", 500);

  track(
    "item_added",
    { userId: user.id },
    {
      store: storeDomain(item.url),
      has_photo: Boolean(item.imageUrl),
      has_price: item.price !== null,
      count: 1,
      source: "link",
      checklist_entry: null,
    },
    { platform: "extension" },
  );

  revalidatePath(`/dashboard/registry/${registryId}`);
  const response: AddProductResponse = { added: { id: inserted.id as string, title: inserted.title as string } };
  return NextResponse.json(response);
}
