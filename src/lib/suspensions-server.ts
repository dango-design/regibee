// Server only. Which accounts are suspended (see "Support actions" in
// .claude/rules/support-view.md). A suspended account can't sign in, since
// it's banned in Supabase Auth, and these helpers hide its profile, lists,
// invitations and comments from everyone else, and stop what Regibee would
// send in its name. Every guest page reads with the service-role client, so
// the access rules can't do this: each place calls one of these.

import { cache } from "react";
import { accountsByEmail } from "@/lib/guest-follows";
import { supabaseAdmin } from "@/lib/supabase-admin";

/** Before 20261220232023_support_actions.sql runs, the table is missing: nobody is suspended. */
function tableMissing(error: { code?: string } | null): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

/** The suspended accounts among these ids. */
export async function suspendedAmong(ids: Iterable<string | null | undefined>): Promise<Set<string>> {
  const unique = [...new Set([...ids].filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return new Set();
  const found = new Set<string>();
  // In chunks, so a long list doesn't make a URL too long.
  for (let start = 0; start < unique.length; start += 200) {
    const { data, error } = await supabaseAdmin
      .from("account_suspensions")
      .select("user_id")
      .in("user_id", unique.slice(start, start + 200));
    if (error) {
      if (!tableMissing(error)) console.error("[suspensions] Couldn't read suspensions:", error.message);
      return found;
    }
    for (const row of data ?? []) found.add(row.user_id as string);
  }
  return found;
}

/** Whether this account is suspended. Once per request for each account. */
export const isSuspended = cache(async (userId: string | null | undefined): Promise<boolean> => {
  if (!userId) return false;
  return (await suspendedAmong([userId])).has(userId);
});

/** Whether any of these accounts is suspended. */
export async function anySuspended(ids: Iterable<string | null | undefined>): Promise<boolean> {
  return (await suspendedAmong(ids)).size > 0;
}

/** The items whose account isn't suspended. */
export async function withoutSuspended<T>(items: T[], idOf: (item: T) => string | null | undefined): Promise<T[]> {
  if (items.length === 0) return items;
  const suspended = await suspendedAmong(items.map(idOf));
  if (suspended.size === 0) return items;
  return items.filter((item) => {
    const id = idOf(item);
    return !id || !suspended.has(id);
  });
}

export interface Suspension {
  reason: string;
  suspendedAt: string;
  suspendedBy: { id: string; name: string | null } | null;
}

/** An account's suspension, for its support page. Null when it isn't suspended. */
export async function loadSuspension(userId: string): Promise<Suspension | null> {
  const { data, error } = await supabaseAdmin
    .from("account_suspensions")
    .select("reason, suspended_at, suspended_by")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    if (tableMissing(error)) return null;
    throw new Error(`Couldn't read the suspension: ${error.message}`);
  }
  if (!data) return null;
  let suspendedBy: Suspension["suspendedBy"] = null;
  if (data.suspended_by) {
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("full_name")
      .eq("id", data.suspended_by)
      .maybeSingle();
    suspendedBy = { id: data.suspended_by as string, name: (profile?.full_name as string | null) ?? null };
  }
  return { reason: data.reason as string, suspendedAt: data.suspended_at as string, suspendedBy };
}

/** Every suspended account. There are few, so comments read them all at once. */
const allSuspended = cache(async (): Promise<Set<string>> => {
  const { data, error } = await supabaseAdmin.from("account_suspensions").select("user_id").limit(5000);
  if (error) {
    if (!tableMissing(error)) console.error("[suspensions] Couldn't read suspensions:", error.message);
    return new Set();
  }
  return new Set((data ?? []).map((row) => row.user_id as string));
});

/**
 * The comments, of these, written by a suspended account: a host's by
 * `author_id`, a guest's by the account their guest row belongs to (linked,
 * or with its confirmed address). Reads the guests only when someone is
 * suspended.
 */
export async function commentsBySuspended(
  rows: { id: string; guest_id: string | null; author_id: string | null }[],
): Promise<Set<string>> {
  const hidden = new Set<string>();
  if (rows.length === 0) return hidden;
  const suspended = await allSuspended();
  if (suspended.size === 0) return hidden;

  const guestIds = [...new Set(rows.flatMap((row) => (row.guest_id ? [row.guest_id] : [])))];
  const accountOf = new Map<string, string>();
  if (guestIds.length > 0) {
    const { data } = await supabaseAdmin.from("event_guests").select("id, email, profile_id").in("id", guestIds);
    const guests = (data ?? []) as { id: string; email: string | null; profile_id: string | null }[];
    const byEmail = await accountsByEmail([
      ...new Set(guests.filter((g) => !g.profile_id && g.email).map((g) => g.email!.trim().toLowerCase())),
    ]);
    for (const g of guests) {
      const account = g.profile_id ?? (g.email ? byEmail.get(g.email.trim().toLowerCase()) : undefined);
      if (account) accountOf.set(g.id, account);
    }
  }
  for (const row of rows) {
    const writer = row.author_id ?? (row.guest_id ? accountOf.get(row.guest_id) : undefined);
    if (writer && suspended.has(writer)) hidden.add(row.id);
  }
  return hidden;
}
