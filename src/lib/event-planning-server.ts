import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { EVENT_IMAGES_BUCKET, eventImageUrlPrefix } from "@/lib/event-images";
import { insertSignupSheet } from "@/lib/signups-server";
import { tellSignupsRemoved } from "@/lib/signup-removals-server";
import { MAX_SIGNUP_ROWS, type SignupSheetWithRows } from "@/lib/signups";
import type { EventDetails } from "@/lib/events";
import {
  MAX_PLAN_CHANGES,
  PLAN_ROW_FULL,
  PLAN_ROW_KINDS,
  PLAN_ROW_LIMITS,
  cleanPlanFields,
  cleanPlanRow,
  guestKey,
  hostKey,
  isEmptyPlan,
  isPlanId,
  planFields,
  planFromSaved,
  planRows,
  signupAsk,
  type EventPlanPage,
  type PlanCleaning,
  type PlanFields,
  type PlanRowKind,
} from "@/lib/event-planning";
import { copyPlan, type PlanCopying } from "@/lib/event-planning-copy";

// Reading and saving an event's plan (src/lib/event-planning.ts). Not a server
// action file: callers check first that the user hosts the event, and for a
// save, that they can edit it (src/lib/actions/event-planning.ts).
//
// Only hosts ever get a plan. Nothing here is called from a loader for guests.

interface SavedRow {
  id: string;
  kind: string;
  position: number;
  data: unknown;
}

/** An event's plan as the database holds it, or null when no host has started one. */
export interface SavedPlan {
  /** A host hid the Planning tab. The plan stays saved. */
  hidden: boolean;
  fields: Record<string, unknown>;
  rows: SavedRow[];
}

export async function getSavedPlan(eventId: string): Promise<SavedPlan | null> {
  const { data: plan } = await supabaseAdmin.from("event_plans").select("*").eq("event_id", eventId).maybeSingle();
  if (!plan) return null;
  // Under 1,000 rows, the most the API returns at once (PLAN_ROW_LIMITS).
  const { data: rows } = await supabaseAdmin
    .from("event_plan_rows")
    .select("id, kind, position, data")
    .eq("event_id", eventId)
    .order("position")
    .order("created_at")
    .order("id");
  return {
    hidden: plan.hidden === true,
    fields: {
      theme: plan.theme,
      pickedVenue: plan.picked_venue,
      pickedQuote: plan.picked_quote,
      quotePaidBy: plan.quote_paid_by,
      splitBetween: plan.split_between,
      groups: plan.supply_groups,
      starter: plan.starter,
      handedOut: plan.handed_out,
    },
    rows: (rows || []) as SavedRow[],
  };
}

/**
 * The plan of an event no host has started yet. Its Planning tab shows anyway,
 * empty, until a host hides it. Nothing is saved until a host adds something.
 */
export const NO_PLAN_YET: SavedPlan = {
  hidden: false,
  fields: { theme: null, pickedVenue: null, pickedQuote: null, quotePaidBy: null, splitBetween: null, groups: null, starter: null, handedOut: null },
  rows: [],
};

/** Starts an event's plan, empty. Does nothing when it has one. */
export async function startPlan(eventId: string): Promise<{ error: string | null }> {
  const { error } = await supabaseAdmin
    .from("event_plans")
    .upsert({ event_id: eventId }, { onConflict: "event_id", ignoreDuplicates: true });
  if (error) {
    console.error("[planning] Failed to start a plan:", error);
    return { error: "Planning didn't start. Try again." };
  }
  return { error: null };
}

/**
 * Shows the event's Planning tab or hides it, for every host. Either one
 * starts a plan when there is none, since the tab shows until a plan says
 * it's hidden. Hiding it changes nothing else on the plan.
 */
export async function setPlanShown(eventId: string, shown: boolean): Promise<{ error: string | null }> {
  const { error } = await supabaseAdmin
    .from("event_plans")
    .upsert({ event_id: eventId, hidden: !shown }, { onConflict: "event_id" });
  if (error) {
    console.error("[planning] Failed to show or hide the Planning tab:", error);
    return { error: shown ? "The Planning tab wasn't added. Try again." : "The Planning tab wasn't hidden. Try again." };
  }
  return { error: null };
}

/** The column each of the plan's own fields is saved in. */
const FIELD_COLUMNS: Record<keyof PlanFields, string> = {
  theme: "theme",
  pickedVenue: "picked_venue",
  pickedQuote: "picked_quote",
  quotePaidBy: "quote_paid_by",
  splitBetween: "split_between",
  groups: "supply_groups",
  starter: "starter",
  handedOut: "handed_out",
};

const fieldColumns = (fields: Partial<PlanFields>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(fields).map(([name, value]) => [FIELD_COLUMNS[name as keyof PlanFields], value]));

/**
 * Puts an event's plan on a copy of the event ("Plan it again"), with the
 * rules in src/lib/event-planning-copy.ts. Copy the guests and the sign-up
 * sheet first: the plan names both.
 *
 * With `bring` false, the plan stays behind. Either way, a Planning tab that
 * a host hid stays hidden on the copy.
 */
export async function copyEventPlan(
  fromEventId: string,
  toEventId: string,
  {
    bring,
    hostIds,
    guestIds,
    ...copying
  }: Omit<PlanCopying, "newId" | "person"> & {
    bring: boolean;
    /** The copy's hosts. */
    hostIds: string[];
    /** The copy's guests, by their id on the old event. */
    guestIds: ReadonlyMap<string, string>;
  },
): Promise<void> {
  const saved = await getSavedPlan(fromEventId);
  if (!saved) return;
  const hosts = new Set(hostIds.map(hostKey));
  const person = (key: string) => {
    if (key.startsWith("host:")) return hosts.has(key) ? key : null;
    if (!key.startsWith("guest:")) return key;
    const id = guestIds.get(key.slice("guest:".length));
    return id ? guestKey(id) : null;
  };
  const old = planFromSaved(saved.fields, saved.rows, { picture: pictureRule(fromEventId) });
  if (!bring || isEmptyPlan(old)) {
    if (saved.hidden) await setPlanShown(toEventId, false);
    return;
  }

  const plan = copyPlan(old, { ...copying, person, newId: () => crypto.randomUUID() });
  const { error } = await supabaseAdmin
    .from("event_plans")
    .insert({ event_id: toEventId, hidden: saved.hidden, ...fieldColumns(planFields(plan)) });
  if (error) {
    console.error("[planning] Failed to copy a plan:", error);
    return;
  }
  const next = new Map<PlanRowKind, number>();
  const rows = planRows(plan).map(({ id, kind, data }) => {
    const position = next.get(kind) ?? 0;
    next.set(kind, position + 1);
    return { id, event_id: toEventId, kind, position, data };
  });
  if (rows.length === 0) return;
  const { error: rowsError } = await supabaseAdmin.from("event_plan_rows").insert(rows);
  if (rowsError) {
    // Without its rows the plan would look like a host had emptied it.
    console.error("[planning] Failed to copy a plan's rows:", rowsError);
    await supabaseAdmin.from("event_plans").delete().eq("event_id", toEventId);
  }
}

/** Every host's and guest's key that a saved plan names. */
function accountKeysIn(saved: SavedPlan): Set<string> {
  const found = JSON.stringify(saved).match(/(?:host|guest):[0-9a-f-]{36}/gi) ?? [];
  return new Set(found);
}

/** Which pictures a board may show: only ones uploaded to this event's own folder. */
function pictureRule(eventId: string): NonNullable<PlanCleaning["picture"]> {
  const prefix = eventImageUrlPrefix(eventId);
  return (src) => src.startsWith(prefix);
}

/**
 * The plan for the event's page, with a name for everyone it can name: the
 * hosts, the guests, and anyone who hosted before and is still named on it.
 * A guest who was taken off the event comes off the plan.
 */
export async function loadEventPlan(
  eventId: string,
  saved: SavedPlan,
  {
    hosts,
    guests,
    signupSheet,
  }: {
    hosts: { userId: string; name: string }[];
    guests: { id: string; name: string }[];
    signupSheet: Pick<SignupSheetWithRows, "items"> | null;
  },
): Promise<EventPlanPage> {
  const people: Record<string, string> = {};
  for (const host of hosts) people[hostKey(host.userId)] = host.name;
  for (const guest of guests) people[guestKey(guest.id)] = guest.name.trim() || "A guest";

  const formerHosts = [...accountKeysIn(saved)]
    .filter((key) => key.startsWith("host:") && !(key in people))
    .map((key) => key.slice("host:".length));
  if (formerHosts.length > 0) {
    const { data: profiles } = await supabaseAdmin.from("profiles").select("id, full_name").in("id", formerHosts);
    for (const profile of profiles || []) people[hostKey(profile.id as string)] = (profile.full_name as string | null)?.trim() || "Someone";
  }

  const plan = planFromSaved(saved.fields, saved.rows, {
    person: (key) => key in people,
    picture: pictureRule(eventId),
    signupItems: new Set((signupSheet?.items ?? []).map((item) => item.id)),
  });
  return { plan, people };
}

const NOT_SAVED = "That wasn't saved. Reload the page and try again.";

interface Put {
  kind: PlanRowKind;
  id: string;
  data: Record<string, unknown>;
}

/**
 * Saves the changes a host made to the plan (planChanges). Each row is
 * cleaned first. A supply or a to-do that asks guests gets a row on the
 * sign-up sheet, kept in step with its name and count, and loses it when it
 * stops asking or is removed. Guests who had signed up for a row that goes
 * get an email, as when a host removes it on the Sign-ups tab.
 *
 * Answers with how many of those emails didn't go out.
 */
export async function applyPlanChanges(
  access: { user: User; event: EventDetails },
  raw: unknown,
  sheet: SignupSheetWithRows | null,
  hostIds: string[],
): Promise<{ error: string } | { error: null; missed: number }> {
  const { event } = access;
  if (!Array.isArray(raw)) return { error: NOT_SAVED };
  if (raw.length === 0) return { error: null, missed: 0 };
  if (raw.length > MAX_PLAN_CHANGES) return { error: "That's too many changes at once. Reload the page and try again." };

  const sent: Put[] = [];
  const removes: string[] = [];
  let sentFields: Record<string, unknown> = {};
  for (const change of raw as Record<string, unknown>[]) {
    if (!change || typeof change !== "object") return { error: NOT_SAVED };
    if (change.type === "put" && isPlanId(change.id) && PLAN_ROW_KINDS.includes(change.kind as PlanRowKind)) {
      sent.push({ kind: change.kind as PlanRowKind, id: change.id, data: change.data as Record<string, unknown> });
    } else if (change.type === "remove" && isPlanId(change.id)) {
      removes.push(change.id);
    } else if (change.type === "set" && change.fields && typeof change.fields === "object") {
      sentFields = { ...sentFields, ...(change.fields as object) };
    } else {
      return { error: NOT_SAVED };
    }
  }

  const started = await startPlan(event.id);
  if (started.error) return { error: started.error };
  const touched = [...sent.map((put) => put.id), ...removes];
  const [saved, elsewhere, guestRows] = await Promise.all([
    getSavedPlan(event.id),
    // An id from another event's plan must never be written over.
    touched.length > 0
      ? supabaseAdmin.from("event_plan_rows").select("id").in("id", touched).neq("event_id", event.id).limit(1)
      : { data: [] },
    supabaseAdmin.from("event_guests").select("id").eq("event_id", event.id).not("rsvp_status", "in", "(requested,declined)"),
  ]);
  if (!saved || (elsewhere.data ?? []).length > 0) return { error: NOT_SAVED };
  const existing = new Map(saved.rows.map((row) => [row.id, row]));

  // Who a row may name: the event's hosts and guests, and anyone the plan names already.
  const known = accountKeysIn(saved);
  for (const id of hostIds) known.add(hostKey(id));
  for (const guest of guestRows.data ?? []) known.add(guestKey(guest.id as string));
  const cleaning: PlanCleaning = { person: (key) => known.has(key), picture: pictureRule(event.id) };

  const puts: Put[] = [];
  for (const put of sent) {
    const before = existing.get(put.id);
    if (before && before.kind !== put.kind) return { error: NOT_SAVED };
    const data = cleanPlanRow(put.kind, put.data, cleaning);
    if (!data) return { error: "Something there couldn't be saved. Check it has a name, then try again." };
    puts.push({ ...put, data });
  }

  // No list grows past its limit.
  const gone = new Set(removes);
  for (const kind of PLAN_ROW_KINDS) {
    const kept = saved.rows.filter((row) => row.kind === kind && !gone.has(row.id)).length;
    const added = puts.filter((put) => put.kind === kind && !existing.has(put.id)).length;
    if (added > 0 && kept + added > PLAN_ROW_LIMITS[kind]) return { error: PLAN_ROW_FULL[kind] };
  }

  // ── The sign-up sheet ──
  const items = new Map((sheet?.items ?? []).map((item) => [item.id, item]));
  const taken = (itemId: string) => (sheet?.claims ?? []).filter((claim) => claim.item_id === itemId).length;
  const linkOf = (rowId: string) => {
    const stored = (existing.get(rowId)?.data as { signupItemId?: unknown } | undefined)?.signupItemId;
    return isPlanId(stored) && items.has(stored) ? stored : null;
  };
  const toCreate: { id: string; label: string; needed: number }[] = [];
  const toUpdate: { id: string; label: string; needed: number }[] = [];
  const toDrop: string[] = [];
  for (const put of puts) {
    if (put.kind !== "supply" && put.kind !== "todo") continue;
    // The link is the server's: whatever the page sent for it is ignored.
    const linked = linkOf(put.id);
    put.data.signupItemId = linked;
    if (put.data.askGuests === true) {
      const ask = signupAsk(put.kind, put.data);
      if (!linked) {
        const id = crypto.randomUUID();
        toCreate.push({ id, ...ask });
        put.data.signupItemId = id;
      } else {
        // Never fewer spots than guests who already took one.
        const needed = Math.max(ask.needed, taken(linked));
        const item = items.get(linked)!;
        if (item.label !== ask.label || item.needed !== needed) toUpdate.push({ id: linked, label: ask.label, needed });
      }
    } else if (linked) {
      toDrop.push(linked);
      put.data.signupItemId = null;
    }
  }
  for (const id of removes) {
    const linked = linkOf(id);
    if (linked) toDrop.push(linked);
  }
  if (toCreate.length > 0) {
    if (items.size - toDrop.length + toCreate.length > MAX_SIGNUP_ROWS) {
      return { error: `A sign-up sheet can have up to ${MAX_SIGNUP_ROWS} rows. Take one off before asking guests for more.` };
    }
    if (!sheet) {
      const made = await insertSignupSheet(event.id, "blank");
      if (made.error) return { error: made.error };
    }
    const start = [...items.values()].reduce((max, item) => Math.max(max, item.sort_order + 1), 0);
    const { error } = await supabaseAdmin
      .from("signup_items")
      .insert(toCreate.map((row, index) => ({ ...row, event_id: event.id, sort_order: start + index })));
    if (error) {
      console.error("[planning] Failed to add sign-up rows:", error);
      return { error: "That wasn't saved: the sign-up sheet couldn't take it. Try again." };
    }
  }

  // ── The plan's rows ──
  if (puts.length > 0) {
    const last = new Map<string, number>();
    for (const row of saved.rows) last.set(row.kind, Math.max(last.get(row.kind) ?? -1, row.position));
    const { error } = await supabaseAdmin.from("event_plan_rows").upsert(
      puts.map((put) => {
        const before = existing.get(put.id);
        const position = before ? before.position : (last.get(put.kind) ?? -1) + 1;
        if (!before) last.set(put.kind, position);
        return { id: put.id, event_id: event.id, kind: put.kind, position, data: put.data };
      }),
      { onConflict: "id" },
    );
    if (error) {
      console.error("[planning] Failed to save rows:", error);
      // Don't leave rows on the sign-up sheet that nothing on the plan points at.
      if (toCreate.length > 0) await supabaseAdmin.from("signup_items").delete().in("id", toCreate.map((row) => row.id)).eq("event_id", event.id);
      return { error: "Your changes weren't saved. Try again." };
    }
  }
  for (const row of toUpdate) {
    await supabaseAdmin.from("signup_items").update({ label: row.label, needed: row.needed }).eq("id", row.id).eq("event_id", event.id);
  }

  if (removes.length > 0) {
    const { error } = await supabaseAdmin.from("event_plan_rows").delete().in("id", removes).eq("event_id", event.id);
    if (error) {
      console.error("[planning] Failed to remove rows:", error);
      return { error: "That wasn't removed. Try again." };
    }
    // A picture taken off the board is deleted, when it was uploaded for this event.
    const prefix = eventImageUrlPrefix(event.id);
    const files = removes
      .map((id) => existing.get(id))
      .filter((row) => row?.kind === "picture")
      .map((row) => String((row!.data as { src?: unknown }).src ?? ""))
      .filter((src) => src.startsWith(prefix) && /^[\w.-]+$/.test(src.slice(prefix.length)))
      .map((src) => `${event.id}/${src.slice(prefix.length)}`);
    if (files.length > 0) await supabaseAdmin.storage.from(EVENT_IMAGES_BUCKET).remove(files);
  }

  // Guests who had signed up for a row that's going hear about it.
  let missed = 0;
  if (sheet && toDrop.length > 0) {
    const claims = sheet.claims.filter((claim) => toDrop.includes(claim.item_id));
    const { data: dropped } = await supabaseAdmin.from("signup_items").delete().in("id", toDrop).eq("event_id", event.id).select("id");
    const went = new Set((dropped ?? []).map((row) => row.id as string));
    ({ missed } = await tellSignupsRemoved(
      access,
      sheet,
      claims.filter((claim) => went.has(claim.item_id)),
    ));
  }

  // ── The plan's own fields ──
  const fields = cleanPlanFields(sentFields, cleaning);
  // Two hosts can each send someone their part, so one doesn't take away what the other's saved.
  if (fields.handedOut) fields.handedOut = { ...cleanPlanFields({ handedOut: saved.fields.handedOut }, cleaning).handedOut, ...fields.handedOut };
  const columns = fieldColumns(fields);
  if (Object.keys(columns).length > 0) {
    const { error } = await supabaseAdmin.from("event_plans").update(columns).eq("event_id", event.id);
    if (error) {
      console.error("[planning] Failed to save the plan's fields:", error);
      return { error: "Your changes weren't saved. Try again." };
    }
  }
  return { error: null, missed };
}
