// Splits families saved the old way into one guest per person, the first time
// the server reads an event's or a group's guests. The rules are in
// src/lib/household-split.ts; this only reads and writes the rows.
//
// Each old guest is claimed before anything is added: the update that turns
// its row into the first person only matches while the row still holds the
// old family. Two page loads at once can't both split it, since only one
// update matches. If adding the other people fails, the row is put back as it
// was, to try again on the next read.

import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { storedQuestions } from "@/lib/rsvp-questions";
import { needsSplit, planGroupSplit, planGuestSplit, type LegacyEmailRow, type LegacyGuest } from "@/lib/household-split";

/** Old guests still to split: a family, people brought, or a count of more than one. */
const OLD_FAMILY = "members.not.is.null,party.not.is.null,party_size.gt.1";

/** Columns every person in a family shares with the guest they came from. */
const SHARED = [
  "invited_at",
  "reminded_at",
  "save_the_date_at",
  "invite_method",
  "responded_at",
] as const;

function newToken(): string {
  return crypto.randomBytes(18).toString("base64url");
}

/**
 * Splits any family on the event still saved the old way. Cheap when there's
 * none: one query that finds no rows. Never throws; a failure leaves the
 * guest as it was and is logged.
 */
export async function splitEventFamilies(eventId: string): Promise<void> {
  try {
    const { data: found } = await supabaseAdmin.from("event_guests").select("*").eq("event_id", eventId).or(OLD_FAMILY);
    const old = (found ?? []) as (LegacyGuest & Record<string, unknown>)[];
    if (old.length === 0) return;

    // A members list of one person, or an empty party, isn't a family: clear it.
    const empty = old.filter((g) => !needsSplit(g));
    if (empty.length > 0) {
      await supabaseAdmin
        .from("event_guests")
        .update({ members: null, party: null })
        .in(
          "id",
          empty.map((g) => g.id),
        );
    }
    const toSplit = old.filter((g) => needsSplit(g));
    if (toSplit.length === 0) return;

    const [{ data: event }, { data: emailRows }] = await Promise.all([
      supabaseAdmin.from("events").select("max_party_size, rsvp_questions").eq("id", eventId).single(),
      supabaseAdmin
        .from("event_guest_emails")
        .select("id, guest_id, member_id, email, email_delivered_at, email_bounced_at, email_opened_at, email_bounces, email_last_bounce_id")
        .in(
          "guest_id",
          toSplit.map((g) => g.id),
        ),
    ]);
    const questions = storedQuestions(event?.rsvp_questions);
    for (const guest of toSplit) {
      const rows = ((emailRows ?? []) as (LegacyEmailRow & { guest_id: string })[]).filter((r) => r.guest_id === guest.id);
      await splitOne(eventId, guest, rows, questions, Number(event?.max_party_size) || 1);
    }
  } catch (err) {
    console.error("[households] Failed to split an event's families:", err);
  }
}

async function splitOne(
  eventId: string,
  guest: LegacyGuest & Record<string, unknown>,
  emailRows: LegacyEmailRow[],
  questions: ReturnType<typeof storedQuestions>,
  eventLimit: number,
): Promise<void> {
  const plan = planGuestSplit(guest, emailRows, questions, eventLimit);
  if (!plan) return;

  // Claim it: only matches while the row still holds the old family.
  const { data: claimed } = await supabaseAdmin
    .from("event_guests")
    .update(plan.update)
    .eq("id", guest.id)
    .or(OLD_FAMILY)
    .select("id");
  if (!claimed || claimed.length === 0) return;

  // Addresses move from event_guest_emails onto the new rows, so they go first.
  if (plan.usedEmailRowIds.length > 0) {
    await supabaseAdmin.from("event_guest_emails").delete().in("id", plan.usedEmailRowIds);
  }

  const shared = Object.fromEntries(SHARED.map((key) => [key, guest[key] ?? null]));
  const inserts = plan.rows.map((row) => ({
    ...(row.id ? { id: row.id } : {}),
    event_id: eventId,
    token: newToken(),
    name: row.name,
    unnamed: row.unnamed,
    is_kid: row.is_kid,
    email: row.email,
    rsvp_status: row.rsvp_status,
    requested_status: row.requested_status,
    party_size: row.party_size,
    kids_count: row.kids_count,
    answers: row.answers,
    added_by_guest: row.added_by_guest,
    household_id: plan.update.household_id,
    max_party_size: plan.update.max_party_size,
    email_delivered_at: row.email_delivered_at,
    email_bounced_at: row.email_bounced_at,
    email_opened_at: row.email_opened_at,
    email_bounces: row.email_bounces,
    email_last_bounce_id: row.email_last_bounce_id,
    ...shared,
  }));
  const { data: added, error } = inserts.length
    ? await supabaseAdmin
        .from("event_guests")
        // Rows without their own id get a new one, not null.
        .insert(inserts, { defaultToNull: false })
        .select("id")
    : { data: [], error: null };
  if (error || !added) {
    console.error("[households] Failed to add a family's people:", error);
    // Put the guest back, and the addresses, to try again next time.
    await supabaseAdmin
      .from("event_guests")
      .update({
        name: guest.name,
        rsvp_status: guest.rsvp_status,
        party_size: guest.party_size,
        kids_count: guest.kids_count,
        answers: guest.answers ?? {},
        members: guest.members ?? null,
        party: guest.party ?? null,
        household_id: guest.household_id ?? null,
        max_party_size: guest.max_party_size ?? null,
      })
      .eq("id", guest.id);
    if (emailRows.length > 0) {
      await supabaseAdmin
        .from("event_guest_emails")
        .insert(emailRows.map(({ id, member_id, email }) => ({ id, member_id, email, event_id: eventId, guest_id: guest.id })));
    }
    return;
  }

  const newIds = added.map((row) => row.id as string);
  const invitedIds = newIds.filter((_, i) => plan.rows[i]?.wasInvited);
  // Everyone in the family keeps the family's tags, and the people invited
  // with it have the sends it was sent, so the Emails view shows them.
  const [{ data: tags }, { data: sends }] = await Promise.all([
    supabaseAdmin.from("event_guest_tags").select("tag_id").eq("guest_id", guest.id),
    invitedIds.length
      ? supabaseAdmin.from("event_send_guests").select("send_id, sent_at").eq("guest_id", guest.id)
      : Promise.resolve({ data: [] as { send_id: string; sent_at: string }[] }),
  ]);
  const tagRows = (tags ?? []).flatMap((t) => newIds.map((id) => ({ guest_id: id, tag_id: t.tag_id, event_id: eventId })));
  if (tagRows.length) await supabaseAdmin.from("event_guest_tags").insert(tagRows);
  const sendRows = (sends ?? []).flatMap((s) =>
    invitedIds.map((id) => ({ send_id: s.send_id, guest_id: id, event_id: eventId, sent_at: s.sent_at })),
  );
  if (sendRows.length) await supabaseAdmin.from("event_send_guests").insert(sendRows);
}

/** The same for a saved group's families. */
export async function splitGroupFamilies(groupId: string): Promise<void> {
  try {
    const { data: found } = await supabaseAdmin
      .from("group_members")
      .select("id, name, email, members, household_id")
      .eq("group_id", groupId)
      .not("members", "is", null);
    const old = found ?? [];
    if (old.length === 0) return;
    const { data: emailRows } = await supabaseAdmin
      .from("group_member_emails")
      .select("id, group_member_id, member_id, email")
      .in(
        "group_member_id",
        old.map((m) => m.id),
      );
    for (const member of old) {
      const rows = (emailRows ?? []).filter((r) => r.group_member_id === member.id);
      const plan = planGroupSplit(member, rows);
      if (!plan) {
        await supabaseAdmin.from("group_members").update({ members: null }).eq("id", member.id);
        continue;
      }
      const { data: claimed } = await supabaseAdmin
        .from("group_members")
        .update(plan.update)
        .eq("id", member.id)
        .not("members", "is", null)
        .select("id");
      if (!claimed || claimed.length === 0) continue;
      if (rows.length) await supabaseAdmin.from("group_member_emails").delete().in("id", rows.map((r) => r.id));
      const { error } = await supabaseAdmin.from("group_members").insert(
        plan.rows.map((row) => ({
          group_id: groupId,
          name: row.name,
          email: row.email,
          is_kid: row.is_kid,
          household_id: plan.update.household_id,
        })),
      );
      if (error) {
        console.error("[households] Failed to add a group family's people:", error);
        await supabaseAdmin
          .from("group_members")
          .update({ name: member.name, members: member.members, household_id: member.household_id ?? null })
          .eq("id", member.id);
      }
    }
  } catch (err) {
    console.error("[households] Failed to split a group's families:", err);
  }
}
