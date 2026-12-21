"use server";

// The support team's actions (see "Support actions" in
// .claude/rules/support-view.md): marking a report handled or open again, and
// suspending an account or lifting its suspension. The support pages are
// otherwise read-only. Each action here checks isSupportAccount itself, since
// a server action is a public endpoint, and records what it did in
// support_actions.

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getSupportViewer } from "@/lib/support";
import { cleanSupportNote } from "@/lib/suspensions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Supabase Auth takes a ban as a length of time. 100 years, until it's lifted. */
const BAN_FOR = "876000h";

/** Null on success, or the words to show. */
type Answer = { error: string | null };

const NOT_ALLOWED: Answer = { error: "Only the support team can do this." };
const NOT_FOUND: Answer = { error: "This isn't here anymore. Reload the page." };

async function record(row: {
  supportUserId: string;
  what: "suspend" | "unsuspend" | "report_handled" | "report_reopened";
  accountId: string | null;
  reportId?: string | null;
  note?: string | null;
}): Promise<string | null> {
  const { error } = await supabaseAdmin.from("support_actions").insert({
    support_user_id: row.supportUserId,
    what: row.what,
    account_id: row.accountId,
    report_id: row.reportId ?? null,
    note: row.note ?? null,
  });
  return error ? error.message : null;
}

// ── Reports ─────────────────────────────────────────────────────────────

/** Marks a report handled, with an optional note. */
export async function markReportHandled(reportId: string, note?: string | null): Promise<Answer> {
  const support = await getSupportViewer();
  if (!support) return NOT_ALLOWED;
  if (typeof reportId !== "string" || !UUID.test(reportId)) return NOT_FOUND;
  const cleaned = cleanSupportNote(note, false);
  if (!cleaned.ok) return { error: cleaned.error };

  const { data, error } = await supabaseAdmin
    .from("content_reports")
    .update({ handled_at: new Date().toISOString(), handled_by: support.id, handled_note: cleaned.note })
    .eq("id", reportId)
    .is("handled_at", null)
    .select("reported_user_id");
  if (error) return { error: "Couldn't save that. Try again." };
  if (!data || data.length === 0) {
    // Someone else marked it first, or it was deleted.
    revalidatePath("/support/reports");
    return { error: "Someone already handled this report, or it's gone. Reload the page." };
  }

  const failed = await record({
    supportUserId: support.id,
    what: "report_handled",
    accountId: (data[0].reported_user_id as string | null) ?? null,
    reportId,
    note: cleaned.note,
  });
  if (failed) console.error("[support] Couldn't record a handled report:", failed);
  revalidatePath("/support/reports");
  return { error: null };
}

/** Puts a handled report back in the open ones. */
export async function reopenReport(reportId: string): Promise<Answer> {
  const support = await getSupportViewer();
  if (!support) return NOT_ALLOWED;
  if (typeof reportId !== "string" || !UUID.test(reportId)) return NOT_FOUND;

  const { data, error } = await supabaseAdmin
    .from("content_reports")
    .update({ handled_at: null, handled_by: null, handled_note: null })
    .eq("id", reportId)
    .not("handled_at", "is", null)
    .select("reported_user_id");
  if (error) return { error: "Couldn't save that. Try again." };
  if (!data || data.length === 0) {
    revalidatePath("/support/reports");
    return { error: "This report is already open, or it's gone. Reload the page." };
  }

  const failed = await record({
    supportUserId: support.id,
    what: "report_reopened",
    accountId: (data[0].reported_user_id as string | null) ?? null,
    reportId,
  });
  if (failed) console.error("[support] Couldn't record a reopened report:", failed);
  revalidatePath("/support/reports");
  return { error: null };
}

// ── Suspending ──────────────────────────────────────────────────────────

/**
 * Suspends an account: it can't sign in, and its profile, lists and
 * invitations stop showing to anyone else. The reason is required.
 */
export async function suspendAccount(userId: string, reason: string): Promise<Answer> {
  const support = await getSupportViewer();
  if (!support) return NOT_ALLOWED;
  if (typeof userId !== "string" || !UUID.test(userId)) return NOT_FOUND;
  if (userId === support.id) return { error: "You can't suspend your own account." };
  const cleaned = cleanSupportNote(reason, true);
  if (!cleaned.ok) return { error: cleaned.error };

  const { data: found } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (!found?.user || found.user.is_anonymous) return NOT_FOUND;

  // Saved first, so the account is hidden even if the ban below fails, and
  // the action is recorded before anything changes for the person.
  const { error: saveError } = await supabaseAdmin
    .from("account_suspensions")
    .upsert(
      { user_id: userId, reason: cleaned.note, suspended_at: new Date().toISOString(), suspended_by: support.id },
      { onConflict: "user_id" },
    );
  if (saveError) return { error: "Couldn't save the suspension. Try again." };

  const failed = await record({ supportUserId: support.id, what: "suspend", accountId: userId, note: cleaned.note });
  if (failed) {
    await supabaseAdmin.from("account_suspensions").delete().eq("user_id", userId);
    return { error: "Couldn't record the suspension, so nothing changed. Try again." };
  }

  // The ban stops every sign-in: password, Google, Apple and refreshing a
  // session. A signed-in browser or app is treated as signed out on its next
  // request, since every page and API route asks Supabase who's signed in.
  const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(userId, { ban_duration: BAN_FOR });
  if (banError) {
    console.error("[support] Couldn't ban a suspended account:", banError.message);
    return {
      error: "The account is hidden, but Supabase didn't stop it signing in. Suspend it again to retry.",
    };
  }

  // Its phones get no more pushes. The app saves a new token after the next sign-in.
  await supabaseAdmin.from("push_tokens").delete().eq("user_id", userId);

  revalidatePath(`/support/users/${userId}`);
  return { error: null };
}

/** Lifts a suspension: the account can sign in again, and its pages show again. */
export async function liftSuspension(userId: string): Promise<Answer> {
  const support = await getSupportViewer();
  if (!support) return NOT_ALLOWED;
  if (typeof userId !== "string" || !UUID.test(userId)) return NOT_FOUND;

  const { error: unbanError } = await supabaseAdmin.auth.admin.updateUserById(userId, { ban_duration: "none" });
  if (unbanError) return { error: "Supabase didn't let the account sign in again. Try again." };

  const { error } = await supabaseAdmin.from("account_suspensions").delete().eq("user_id", userId);
  if (error) return { error: "Couldn't lift the suspension. Try again." };

  const failed = await record({ supportUserId: support.id, what: "unsuspend", accountId: userId });
  if (failed) console.error("[support] Couldn't record a lifted suspension:", failed);

  revalidatePath(`/support/users/${userId}`);
  return { error: null };
}
