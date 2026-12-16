// The pages behind invite links, as the phone app loads them
// (src/lib/invite-pages.ts, through /api/app/data). Anyone with a link sees
// who sent it and what it's for, as on the website. Answering takes an
// account, and an address request says nothing to anyone but the list's owner.

import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./test";
import { createAccount, createWishlist, db, uniqueId } from "./fixtures";
import { localSupabase } from "./local-supabase";

const anon = () => createClient(localSupabase().apiUrl, localSupabase().anonKey, { auth: { persistSession: false } });
const secret = () => randomBytes(24).toString("hex");

async function signInToApp(account: { email: string; password: string }) {
  const { data, error } = await anon().auth.signInWithPassword(account);
  if (error || !data.session) throw error ?? new Error("No session");
  return data.session.access_token;
}

async function load(request: APIRequestContext, loader: string, token: string, as?: string) {
  const response = await request.post("/api/app/data", {
    headers: as ? { Authorization: `Bearer ${as}` } : {},
    data: { loader, args: [token] },
  });
  expect(response.ok(), loader).toBe(true);
  return (await response.json()).data;
}

async function run(request: APIRequestContext, as: string, action: string, ...args: unknown[]) {
  const response = await request.post("/api/app/action", { headers: { Authorization: `Bearer ${as}` }, data: { action, args } });
  return { status: response.status(), result: (await response.json()).result };
}

test("the app opens list, co-host and list request links, and answering takes an account", async ({ request }) => {
  const host = await createAccount("Hal Host");
  const friend = await createAccount("Fran Friend");
  const { registry } = await createWishlist(host.id);
  const title = `Game Night ${uniqueId()}`;
  const { data: event } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-event-${uniqueId()}`, title, event_type: "gathering", event_date: "2027-05-15" })
    .select("id")
    .single()
    .throwOnError();
  const tokens = { list: secret(), host: secret(), request: secret() };
  await db.from("registry_invites").insert({ registry_id: registry.id, invited_by: host.id, token: tokens.list, max_uses: 1 }).throwOnError();
  await db.from("event_host_invites").insert({ event_id: event!.id, invited_by: host.id, token: tokens.host, role: "view" }).throwOnError();
  await db
    .from("event_list_requests")
    .insert({ event_id: event!.id, requested_by: host.id, name: "Fran", email: friend.email, token: tokens.request })
    .throwOnError();

  // Signed out: who asked and what for, and no ids or emails.
  const signedOut = [
    await load(request, "managerInvite", tokens.list),
    await load(request, "hostInvite", tokens.host),
    await load(request, "listRequest", tokens.request),
  ];
  expect(signedOut[0]).toMatchObject({ status: "open", signedIn: false, listTitle: registry.title, inviter: { name: "Hal Host" } });
  expect(signedOut[1]).toMatchObject({ status: "open", signedIn: false, viewOnly: true, event: { title } });
  expect(signedOut[2]).toMatchObject({ status: "open", signedIn: false, host: { name: "Hal Host" }, event: { title } });
  for (const secretValue of [host.id, host.email, friend.email, registry.id, event!.id]) {
    expect(JSON.stringify(signedOut)).not.toContain(secretValue);
  }

  // A signed-out phone's guest session can't answer any of them.
  const { data: guest } = await anon().auth.signInAnonymously();
  for (const [action, token] of [
    ["registry.acceptInvite", tokens.list],
    ["events.acceptCoHostInvite", tokens.host],
    ["events.acceptListRequest", tokens.request],
  ]) {
    expect((await run(request, guest.session!.access_token, action, token)).status, action).toBe(403);
  }

  const as = await signInToApp(friend);
  expect((await run(request, as, "registry.acceptInvite", tokens.list)).result.error).toBeUndefined();
  expect(await load(request, "managerInvite", tokens.list, as)).toMatchObject({ status: "manager", registryId: registry.id });
  expect((await run(request, as, "events.acceptCoHostInvite", tokens.host)).result).toEqual({ error: null, eventId: event!.id });
  expect((await run(request, as, "events.acceptListRequest", tokens.request)).result.registryId).toBeTruthy();
  expect(await load(request, "listRequest", tokens.request, as)).toMatchObject({ status: "done" });

  expect(await load(request, "managerInvite", tokens.list)).toEqual({ status: "used", ownerName: "Hal Host" });
  expect(await load(request, "managerInvite", secret())).toEqual({ status: "invalid" });
  expect(await load(request, "hostInvite", secret())).toEqual({ status: "expired" });
  expect(await load(request, "listRequest", secret())).toEqual({ status: "gone" });
});

test("an address request shows who asked only to the list's owner", async ({ request }) => {
  const owner = await createAccount("Olive Owner");
  const other = await createAccount("Sam Stranger");
  const { registry } = await createWishlist(owner.id);
  const { data: asked } = await db
    .from("address_requests")
    .insert({ registry_id: registry.id, name: "Pat Guest", email: "pat@example.com" })
    .select("id")
    .single()
    .throwOnError();

  expect(await load(request, "addressRequest", asked!.id)).toEqual({ signedIn: false, request: null });
  expect(await load(request, "addressRequest", asked!.id, await signInToApp(other))).toEqual({ signedIn: true, request: null });
  const mine = await load(request, "addressRequest", asked!.id, await signInToApp(owner));
  expect(mine.request).toMatchObject({ name: "Pat Guest", email: "pat@example.com", status: "open", listTitle: registry.title, saved: false });
});
