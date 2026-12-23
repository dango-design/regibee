"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { track } from "@/lib/analytics-server";
import { isUuid } from "@/lib/extension";
import { GIFTS_PATH, nameKey, parseGift, parsePeople, type GiftInput, type GiftWay, type PickedPerson } from "@/lib/gift-history";
import { PERSON_COLUMNS, readHistoryPeople, type PersonRow } from "@/lib/gift-history-server";
import { followedPeople } from "@/lib/gift-idea-people-server";
import { nothingKey, readRoundupKey } from "@/lib/gift-roundup";
import { cleanPersonName } from "@/lib/households";
import { displayName } from "@/lib/profile-link";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Writing down gifts, and who they're from or for (src/lib/gift-history.ts).
//
// The browser can't reach these tables, so everything here runs with the
// service-role client, always with the signed-in account's own id as
// `owner_id`. Nobody else is told about any of it, and the only thing sent to
// analytics is that a gift was written down.

export type HistoryResult = { error: string } | { success: true };
/** `entryKey` is the person's or couple's page. */
export type SavedGiftResult = { error: string } | { success: true; id: string; entryKey: string };
export type SavedPeopleResult = { error: string } | { success: true; entryKey: string };

const NOT_SAVED = "That didn't save. Try again in a moment.";
const NEEDS_ACCOUNT = "You need an account to do this.";

function refresh() {
  revalidatePath(GIFTS_PATH, "layout");
  revalidatePath("/dashboard");
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

const keyOf = (row: Pick<PersonRow, "id" | "household_id">) => row.household_id ?? row.id;

/**
 * The rows for these people, adding the ones who aren't in the history yet. A
 * profile counts only for someone this account follows. Two or more people
 * named together become a couple when at least one is new and none is in a
 * couple already, so "Glinda & Fiyero" is one entry, and a puzzle from two
 * friends who each have their own entry leaves them as they are.
 */
async function rowsFor(ownerId: string, picked: PickedPerson[]): Promise<PersonRow[]> {
  const [rows, follows] = await Promise.all([
    readHistoryPeople(ownerId),
    picked.some((person) => person.publicId) ? followedPeople(ownerId) : Promise.resolve([]),
  ]);
  const found: PersonRow[] = [];
  let added = false;
  for (const person of picked) {
    const follow = person.publicId ? follows.find((followed) => followed.public_id === person.publicId) : undefined;
    const key = nameKey(person.name);
    let row =
      (person.id ? rows.find((r) => r.id === person.id) : undefined) ??
      (follow ? rows.find((r) => r.person_id === follow.id) : undefined) ??
      // Someone with the same name, unless that's a different account.
      rows.find((r) => (nameKey(r.name) === key || r.also_names.includes(key)) && (!follow || !r.person_id));
    if (row && follow && !row.person_id) {
      const { error } = await supabaseAdmin
        .from("gift_history_people")
        .update({ person_id: follow.id })
        .eq("id", row.id)
        .eq("owner_id", ownerId);
      if (error) throw error;
      row.person_id = follow.id;
    }
    if (!row) {
      const { data, error } = await supabaseAdmin
        .from("gift_history_people")
        .insert({ owner_id: ownerId, name: person.name || displayName(follow ?? { full_name: null }), person_id: follow?.id ?? null })
        .select(PERSON_COLUMNS)
        .single();
      if (error) throw error;
      row = data as PersonRow;
      rows.push(row);
      added = true;
    }
    if (!found.includes(row)) found.push(row);
  }
  if (added && found.length > 1 && found.every((row) => !row.household_id && !row.is_partner)) await makeHousehold(ownerId, found);
  return found;
}

/** Puts these people in one entry, in this order. */
async function makeHousehold(ownerId: string, rows: PersonRow[], id: string = randomUUID()): Promise<string> {
  for (const [position, row] of rows.entries()) {
    const { error } = await supabaseAdmin
      .from("gift_history_people")
      .update({ household_id: id, household_position: position })
      .eq("id", row.id)
      .eq("owner_id", ownerId);
    if (error) throw error;
    row.household_id = id;
  }
  return id;
}

/** Someone left alone in a couple is on their own again. */
async function dropEmptyHouseholds(ownerId: string, ids: (string | null)[]): Promise<void> {
  const households = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (households.length === 0) return;
  const rows = await readHistoryPeople(ownerId);
  const alone = households.flatMap((id) => {
    const members = rows.filter((row) => row.household_id === id);
    return members.length === 1 ? [members[0].id] : [];
  });
  if (alone.length === 0) return;
  const { error } = await supabaseAdmin
    .from("gift_history_people")
    .update({ household_id: null, household_position: null })
    .eq("owner_id", ownerId)
    .in("id", alone);
  if (error) throw error;
}

/** Writes down a gift, or changes the one with this id. */
export async function saveHistoryGift(input: GiftInput, id?: string): Promise<SavedGiftResult> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error || NEEDS_ACCOUNT };
  if (id !== undefined && !isUuid(id)) return { error: "That gift doesn't exist." };

  const parsed = parseGift(input, today());
  if (parsed.error !== undefined) return { error: parsed.error };
  const picked = parsePeople(input?.people);
  if (picked.length === 0) return { error: parsed.fields.way === "in" ? "Say who it was from." : "Say who it was for." };

  try {
    const people = await rowsFor(user.id, picked);
    const { fields } = parsed;
    const { data, error: saveError } = await supabaseAdmin.rpc("save_gift_history_gift", {
      p_owner_id: user.id,
      p_gift_id: id ?? null,
      p_way: fields.way,
      p_title: fields.title,
      p_note: fields.note,
      p_occasion: fields.occasion,
      p_given_year: fields.year,
      p_given_month: fields.month,
      // A gift between the two partners is from or to the viewer alone.
      p_ours: people.some((row) => row.is_partner) ? "me" : fields.ours,
      p_person_ids: people.map((row) => row.id),
    });
    if (saveError) throw saveError;
    if (!data) return { error: "That gift was deleted." };
    // Only that a gift was written down: nothing about it or anyone in it.
    if (id === undefined) track("gift_written_down", { userId: user.id }, {});
    refresh();
    return { success: true, id: data as string, entryKey: keyOf(people[0]) };
  } catch (thrown) {
    console.error("[gift-history] Failed to save a gift:", thrown);
    return { error: "The gift wasn't saved. Try again in a moment." };
  }
}

export async function deleteHistoryGift(id: string): Promise<HistoryResult> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error || NEEDS_ACCOUNT };
  if (!isUuid(id)) return { error: "That gift doesn't exist." };
  const { error: deleteError } = await supabaseAdmin.from("gift_history_gifts").delete().eq("id", id).eq("owner_id", user.id);
  if (deleteError) {
    console.error("[gift-history] Failed to delete a gift:", deleteError);
    return { error: "The gift wasn't deleted. Try again in a moment." };
  }
  refresh();
  return { success: true };
}

/** One person on an entry's edit form. */
export interface PersonEdit {
  /** Their row, when they have one. */
  id?: string;
  name: string;
  /** What their gifts on Regibee call them, for someone with no row yet. */
  was?: string;
  /** Their profile, or null for none. */
  publicId: string | null;
}

/**
 * Changes who is on an entry: their names, their profiles, and who's a couple.
 * `before` is the rows that were on it. Anyone left out goes back to an entry
 * of their own, with their gifts.
 */
export async function saveHistoryPeople(edits: PersonEdit[], before: string[]): Promise<SavedPeopleResult> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error || NEEDS_ACCOUNT };
  const wanted = (Array.isArray(edits) ? edits.slice(0, 20) : []).flatMap((edit) => {
    const name = cleanPersonName(edit?.name);
    return name ? [{ ...edit, name }] : [];
  });
  if (wanted.length === 0) return { error: "Add a name." };

  try {
    const [rows, follows] = await Promise.all([readHistoryPeople(user.id), followedPeople(user.id)]);
    const kept: PersonRow[] = [];
    for (const edit of wanted) {
      const follow = edit.publicId ? follows.find((followed) => followed.public_id === edit.publicId) : undefined;
      if (edit.publicId && !follow) return { error: "You can only link someone you follow." };
      const row = edit.id ? rows.find((r) => r.id === edit.id) : undefined;
      if (edit.id && !row) return { error: "Someone here was removed. Reload the page." };
      const taken = follow && rows.find((r) => r.person_id === follow.id && r.id !== row?.id);
      if (taken) return { error: `${taken.name} already has that profile.` };

      // Their gifts on Regibee still find them by the name they had.
      const old = nameKey(row?.name ?? edit.was ?? "");
      const alsoNames = [...new Set([...(row?.also_names ?? []), old])].filter((key) => key && key !== nameKey(edit.name)).slice(-50);
      const fields = { name: edit.name, person_id: follow?.id ?? null, also_names: alsoNames };
      const saved = row
        ? await supabaseAdmin.from("gift_history_people").update(fields).eq("id", row.id).eq("owner_id", user.id).select(PERSON_COLUMNS).single()
        : await supabaseAdmin.from("gift_history_people").insert({ ...fields, owner_id: user.id }).select(PERSON_COLUMNS).single();
      if (saved.error) throw saved.error;
      if (!kept.some((r) => r.id === saved.data.id)) kept.push(saved.data as PersonRow);
    }

    const keptIds = new Set(kept.map((row) => row.id));
    const old = rows.filter((row) => Array.isArray(before) && before.includes(row.id));
    const left = old.filter((row) => !keptIds.has(row.id));
    if (left.length > 0) {
      const { error: leaveError } = await supabaseAdmin
        .from("gift_history_people")
        .update({ household_id: null, household_position: null })
        .eq("owner_id", user.id)
        .in("id", left.map((row) => row.id));
      if (leaveError) throw leaveError;
    }
    const households = kept.map((row) => row.household_id);
    const entryKey =
      kept.length > 1
        ? await makeHousehold(user.id, kept, old.find((row) => row.household_id && keptIds.has(row.id))?.household_id ?? undefined)
        : kept[0].id;
    await dropEmptyHouseholds(user.id, [...households, ...old.map((row) => row.household_id)]);
    refresh();
    return { success: true, entryKey };
  } catch (thrown) {
    console.error("[gift-history] Failed to save people:", thrown);
    return { error: NOT_SAVED };
  }
}

/**
 * Says one person is another one in the history, so their gifts are together:
 * "Rose Chen" on a gift from Regibee is Aunt Rose.
 */
export async function mergeHistoryPeople(from: PickedPerson, into: PickedPerson): Promise<SavedPeopleResult> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error || NEEDS_ACCOUNT };
  const [source] = parsePeople([from]);
  const [target] = parsePeople([into]);
  if (!source || !target) return { error: "Pick who it is." };

  try {
    const [stays] = await rowsFor(user.id, [target]);
    if (source.id) {
      const { data, error: mergeError } = await supabaseAdmin.rpc("merge_gift_history_people", {
        p_owner_id: user.id,
        p_from: source.id,
        p_into: stays.id,
        p_names: [nameKey(source.name)],
      });
      if (mergeError) throw mergeError;
      if (!data) return { error: "Someone here was removed. Reload the page." };
    } else {
      const follow = source.publicId && !stays.person_id
        ? (await followedPeople(user.id)).find((person) => person.public_id === source.publicId)
        : undefined;
      const { error: nameError } = await supabaseAdmin
        .from("gift_history_people")
        .update({
          also_names: [...new Set([...stays.also_names, nameKey(source.name)])].slice(-50),
          ...(follow ? { person_id: follow.id } : {}),
        })
        .eq("id", stays.id)
        .eq("owner_id", user.id);
      if (nameError) throw nameError;
    }
    await dropEmptyHouseholds(user.id, (await readHistoryPeople(user.id)).map((row) => row.household_id));
    refresh();
    return { success: true, entryKey: keyOf(stays) };
  } catch (thrown) {
    console.error("[gift-history] Failed to put two people together:", thrown);
    return { error: NOT_SAVED };
  }
}

/**
 * Deletes people and the gifts written down for them. A gift that was also
 * from someone else stays with that person. Gifts on Regibee aren't touched.
 */
export async function removeHistoryPeople(ids: string[]): Promise<HistoryResult> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error || NEEDS_ACCOUNT };
  const people = Array.isArray(ids) ? ids.filter((id) => isUuid(id)).slice(0, 20) : [];
  if (people.length === 0) return { error: "They're not in your gift history." };

  try {
    const links = await supabaseAdmin.from("gift_history_gift_people").select("gift_id").eq("owner_id", user.id).in("person_id", people);
    if (links.error) throw links.error;
    const giftIds = [...new Set((links.data ?? []).map((link) => link.gift_id as string))];
    for (let i = 0; i < giftIds.length; i += 100) {
      const part = giftIds.slice(i, i + 100);
      const everyone = await supabaseAdmin
        .from("gift_history_gift_people")
        .select("gift_id, person_id")
        .eq("owner_id", user.id)
        .in("gift_id", part);
      if (everyone.error) throw everyone.error;
      const shared = new Set((everyone.data ?? []).filter((link) => !people.includes(link.person_id as string)).map((link) => link.gift_id));
      const theirs = part.filter((id) => !shared.has(id));
      if (theirs.length === 0) continue;
      const { error: giftsError } = await supabaseAdmin.from("gift_history_gifts").delete().eq("owner_id", user.id).in("id", theirs);
      if (giftsError) throw giftsError;
    }
    // Last, so a failure before this leaves people to try again with.
    const { error: peopleError } = await supabaseAdmin.from("gift_history_people").delete().eq("owner_id", user.id).in("id", people);
    if (peopleError) throw peopleError;
    refresh();
    return { success: true };
  } catch (thrown) {
    console.error("[gift-history] Failed to remove people:", thrown);
    return { error: "They weren't removed. Try again in a moment." };
  }
}

/** Says who the viewer gives and gets gifts with, or nobody (null). They aren't told. */
export async function setGiftPartner(person: PickedPerson | null): Promise<HistoryResult> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error || NEEDS_ACCOUNT };
  const [picked] = person ? parsePeople([person]) : [];
  if (person && !picked) return { error: "Add their name." };

  try {
    const row = picked ? (await rowsFor(user.id, [picked]))[0] : null;
    const { error: clearError } = await supabaseAdmin
      .from("gift_history_people")
      .update({ is_partner: false })
      .eq("owner_id", user.id)
      .eq("is_partner", true);
    if (clearError) throw clearError;
    if (row) {
      const { error: setError } = await supabaseAdmin
        .from("gift_history_people")
        .update({ is_partner: true })
        .eq("id", row.id)
        .eq("owner_id", user.id);
      if (setError) throw setError;
    }
    refresh();
    return { success: true };
  } catch (thrown) {
    console.error("[gift-history] Failed to save a partner:", thrown);
    return { error: NOT_SAVED };
  }
}

// ── The round-up (src/lib/gift-roundup.ts) ───────────────────

type RoundupRow = { nothing: string[]; thanked: string[] };

/** Changes one round-up's saved answers, starting it if this is its first. */
async function changeRoundup(
  key: string,
  change: (row: RoundupRow) => Partial<RoundupRow> & { hidden_at?: string; done_at?: string },
): Promise<HistoryResult> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error || NEEDS_ACCOUNT };
  if (typeof key !== "string" || !readRoundupKey(key)) return { error: "That round-up doesn't exist." };
  const { data, error: readError } = await supabaseAdmin
    .from("gift_history_roundups")
    .select("nothing, thanked")
    .eq("owner_id", user.id)
    .eq("occasion_key", key)
    .maybeSingle();
  if (readError) {
    console.error("[gift-history] Failed to read a round-up:", readError);
    return { error: NOT_SAVED };
  }
  const { error: saveError } = await supabaseAdmin
    .from("gift_history_roundups")
    .upsert(
      { owner_id: user.id, occasion_key: key, ...change((data as RoundupRow | null) ?? { nothing: [], thanked: [] }) },
      { onConflict: "owner_id,occasion_key" },
    );
  if (saveError) {
    console.error("[gift-history] Failed to save a round-up:", saveError);
    return { error: NOT_SAVED };
  }
  refresh();
  return { success: true };
}

/** "Nothing" for one person, or takes it back. */
export async function setRoundupNothing(key: string, way: GiftWay, rowKey: string, nothing: boolean): Promise<HistoryResult> {
  if (typeof rowKey !== "string" || !rowKey || rowKey.length > 140) return { error: NOT_SAVED };
  const answer = nothingKey(way === "out" ? "out" : "in", rowKey);
  return changeRoundup(key, (row) => ({
    nothing: nothing ? [...new Set([...row.nothing, answer])].slice(-400) : row.nothing.filter((said) => said !== answer),
  }));
}

/** "Not now": Home stops asking. The Gifts view still has it. */
export async function hideRoundup(key: string): Promise<HistoryResult> {
  return changeRoundup(key, () => ({ hidden_at: new Date().toISOString() }));
}

export async function finishRoundup(key: string): Promise<HistoryResult> {
  return changeRoundup(key, () => ({ done_at: new Date().toISOString() }));
}

/** "Already thanked", or takes it back. Nobody gets anything. */
export async function setGiftThanked(gift: { id: string; source: "noted" | "regibee" }, roundupKey: string, thanked: boolean): Promise<HistoryResult> {
  if (!gift || !isUuid(gift.id)) return { error: "That gift doesn't exist." };
  // A gift on Regibee isn't this account's to change, so the round-up remembers it.
  if (gift.source === "regibee") {
    return changeRoundup(roundupKey, (row) => ({
      thanked: thanked ? [...new Set([...row.thanked, gift.id])].slice(-400) : row.thanked.filter((id) => id !== gift.id),
    }));
  }
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error || NEEDS_ACCOUNT };
  const { error: saveError } = await supabaseAdmin
    .from("gift_history_gifts")
    .update({ thanked_at: thanked ? new Date().toISOString() : null })
    .eq("id", gift.id)
    .eq("owner_id", user.id);
  if (saveError) {
    console.error("[gift-history] Failed to mark a gift as thanked:", saveError);
    return { error: NOT_SAVED };
  }
  refresh();
  return { success: true };
}
