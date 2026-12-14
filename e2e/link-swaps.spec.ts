// Links the browser extension swaps for store registry links: the list's page
// shows which ones, and an old link can be put back (src/lib/link-swaps.ts).
//
// The extension isn't in these tests. They send its API what it sends when a
// manager opens their registry at Amazon, and what its popup sends from one
// product's page.

import { createClient } from "@supabase/supabase-js";
import { expect, test, type APIRequestContext } from "./test";
import { createRegistryWithItem, db, signIn, waitForReact } from "./fixtures";
import { localSupabase } from "./local-supabase";

const PLAIN = (id: string) => `https://www.amazon.com/dp/${id}`;
const REGISTRY = (id: string) => `${PLAIN(id)}?colid=E2ELIST&coliid=I${id}`;

/** The extension's calls, as this account. */
async function extensionFor(request: APIRequestContext, account: { email: string; password: string }, registryId: string) {
  const { apiUrl, anonKey } = localSupabase();
  const { data, error } = await createClient(apiUrl, anonKey, { auth: { persistSession: false } }).auth.signInWithPassword(account);
  if (error) throw error;
  const headers = { Authorization: `Bearer ${data.session.access_token}` };
  const item = (id: string) => ({ url: REGISTRY(id), title: `Item ${id}`, price: null, imageUrl: null, quantity: 1 });

  const link = async (ids: string[]) => {
    const response = await request.patch("/api/extension/items", { headers, data: { registryId, items: ids.map(item) } });
    expect(response.ok()).toBe(true);
    return ((await response.json()) as { linked: { id: string }[] }).linked.map((l) => l.id);
  };
  return {
    /** Opening the store's registry: checks every item, then swaps the ones with a plain link. Returns what it swapped. */
    async openStoreRegistry(ids: string[]) {
      const response = await request.post("/api/extension/items/check", {
        headers,
        data: { registryId, urls: ids.map(REGISTRY), items: ids.map((id) => ({ url: REGISTRY(id), title: `Item ${id}` })) },
      });
      expect(response.ok()).toBe(true);
      const { plain } = (await response.json()) as { plain: string[] };
      const toLink = ids.filter((id) => plain.includes(`amazon:${id}`));
      return toLink.length > 0 ? link(toLink) : [];
    },
    /** Whether the popup on one product's page offers "Use this registry link". */
    async offersLink(id: string) {
      const response = await request.post("/api/extension/items/check", { headers, data: { registryId, urls: [REGISTRY(id)] } });
      return ((await response.json()) as { plain: string[] }).plain.includes(`amazon:${id}`);
    },
    link,
    /** The plain links the popup's home screen counts at Amazon. */
    async plainCount() {
      const response = await request.get("/api/extension/me", { headers });
      const me = (await response.json()) as { registries: { id: string; plainLinks: { amazon?: number } }[] };
      return me.registries.find((r) => r.id === registryId)?.plainLinks.amazon ?? 0;
    },
  };
}

async function linkOf(itemId: string) {
  const { data } = await db.from("registry_items").select("external_url").eq("id", itemId).single();
  return data?.external_url;
}

test("the list page shows the links the extension swapped, and an old one put back stays", async ({ page, request }) => {
  const { owner, registry, item } = await createRegistryWithItem();
  const { error } = await db.from("registry_items").update({ title: "Sound Machine", external_url: PLAIN("B0E2ESWAP1") }).eq("id", item.id);
  if (error) throw error;
  const { data: second, error: insertError } = await db
    .from("registry_items")
    .insert({ registry_id: registry.id, title: "Sleepsack", external_url: PLAIN("B0E2ESWAP2") })
    .select("id")
    .single();
  if (insertError) throw insertError;

  const extension = await extensionFor(request, owner, registry.id);
  const ids = ["B0E2ESWAP1", "B0E2ESWAP2"];
  expect((await extension.openStoreRegistry(ids)).sort()).toEqual([item.id, second.id].sort());

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  const review = page.getByRole("region", { name: "Amazon registry links added to 2 items" });
  await expect(review).toBeVisible();
  await expect(review.getByRole("link", { name: "Old link for Sleepsack" })).toHaveAttribute("href", PLAIN("B0E2ESWAP2"));
  await expect(review.getByRole("link", { name: "Registry link for Sleepsack" })).toHaveAttribute("href", REGISTRY("B0E2ESWAP2"));

  // Put one back.
  const back = review.getByRole("button", { name: "Switch back to the old link for Sleepsack" });
  await waitForReact(back);
  await back.click();
  await expect(review.getByRole("button", { name: "Use the registry link for Sleepsack" })).toBeVisible();
  await expect.poll(() => linkOf(second.id)).toBe(PLAIN("B0E2ESWAP2"));
  expect(await linkOf(item.id)).toBe(REGISTRY("B0E2ESWAP1"));

  await review.getByRole("button", { name: "Looks good" }).click();
  await expect(review).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sleepsack" })).toBeVisible();
  await expect(page.getByRole("region", { name: /registry link/ })).toHaveCount(0);
  // They chose the plain link, so nothing nags about it.
  await expect(page.getByText(/has a plain Amazon link/)).toHaveCount(0);
  expect(await extension.plainCount()).toBe(0);

  // The next visit to the store's registry leaves it alone.
  expect(await extension.openStoreRegistry(ids)).toEqual([]);
  expect(await linkOf(second.id)).toBe(PLAIN("B0E2ESWAP2"));

  // On the product's own page, the owner can still choose the registry link.
  expect(await extension.offersLink("B0E2ESWAP2")).toBe(true);
  expect(await extension.link(["B0E2ESWAP2"])).toEqual([second.id]);
  expect(await linkOf(second.id)).toBe(REGISTRY("B0E2ESWAP2"));
});

test("the saved links can't be read directly, and an edited item's link isn't offered back", async ({ page, request }) => {
  const { owner, registry, item } = await createRegistryWithItem();
  const { error } = await db.from("registry_items").update({ external_url: PLAIN("B0E2ESWAP3") }).eq("id", item.id);
  if (error) throw error;
  const extension = await extensionFor(request, owner, registry.id);
  expect(await extension.openStoreRegistry(["B0E2ESWAP3"])).toEqual([item.id]);

  // A signed-in account can't read the saved links directly.
  const { apiUrl, anonKey } = localSupabase();
  const client = createClient(apiUrl, anonKey, { auth: { persistSession: false } });
  await client.auth.signInWithPassword(owner);
  const { data: rows } = await client.from("item_link_swaps").select("item_id");
  expect(rows ?? []).toEqual([]);

  // Someone gives the item another link: the swap isn't there to undo anymore.
  await db.from("registry_items").update({ external_url: "https://www.example.com/other" }).eq("id", item.id);
  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await expect(page.getByRole("heading", { name: registry.title })).toBeVisible();
  await expect(page.getByRole("region", { name: /registry link/ })).toHaveCount(0);
});
