"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { EMAILS_UNAVAILABLE } from "@/lib/account-levels";
import { addressProblem, cleanAddress, cleanAskerName, emailsOwner } from "@/lib/address-requests";
import { askerIsBlocked, getAddressRequest } from "@/lib/address-requests-server";
import { looksLikeEmail, normalizeEmail } from "@/lib/email-address";
import { notifyAddressRequest, sendAddressToGuest } from "@/lib/email";
import { noEmailsMessage, reserveEmails, settleEmails, visitorEmailAllowance } from "@/lib/email-budget";
import { isUuid } from "@/lib/extension";
import { findListBySlug } from "@/lib/list-links";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { RegistrySettings } from "@/lib/types";
import { createClient } from "@/utils/supabase/server";

// A guest asks where to send a gift, and the list's owner answers (see
// "Asking for an address" in CLAUDE.md). The address goes only to the email
// the guest typed, so whoever gets it can read that inbox.

type Result = { success: true; error?: undefined } | { success?: undefined; error: string };

const SAVE_FAILED = "We couldn't save that. Try again in a moment.";
const GONE = "This request isn't here anymore.";

/**
 * Asks the list's owner for their address. Anyone with the list's link can
 * ask, signed in or not. The answer is the same whether the owner is emailed
 * or not: a guest they turned down or blocked isn't told.
 */
export async function askForAddress(input: { slug: string; name: string; email: string }): Promise<Result> {
  const name = cleanAskerName(input?.name);
  const email = normalizeEmail(String(input?.email ?? ""));
  if (!name || !email) return { error: "Add your name and email." };
  if (!looksLikeEmail(email)) return { error: "Enter a whole email address." };

  // By its link, not its id, so someone with a link that was turned off can't
  // ask. A link from before the list was renamed still works.
  const link = await findListBySlug(String(input?.slug ?? ""));
  if (!link) return { error: "This list isn't here anymore." };
  const { data: list } = await supabaseAdmin
    .from("registries")
    .select("id, owner_id, title, is_private, settings")
    .eq("id", link.id)
    .maybeSingle();
  if (!list || list.is_private) return { error: "This list isn't here anymore." };
  if ((list.settings as RegistrySettings | null)?.shipping_address?.trim()) {
    return { error: "This list has an address now. Reserve the gift to see it." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.id === list.owner_id) return { error: "This is your own list." };

  const { data: earlier, error: readError } = await supabaseAdmin
    .from("address_requests")
    .select("id, status, asked_at")
    .eq("registry_id", list.id)
    .eq("email", email)
    .maybeSingle();
  if (readError) {
    console.error("[address requests] Failed to read an earlier request:", readError);
    return { error: SAVE_FAILED };
  }
  if (!emailsOwner(earlier, Date.now())) return { success: true };
  if (await askerIsBlocked(list.owner_id, user && !user.is_anonymous ? user.id : null, email)) return { success: true };

  // The email is the whole request, so with none left nothing is saved.
  const allow = visitorEmailAllowance({ pageId: list.id, ownerId: list.owner_id }, "address_request");
  if ((await allow(1)) < 1) return { error: EMAILS_UNAVAILABLE };

  // Two requests at once: only one changes the row, and only that one emails.
  const row = { name, status: "open", asked_at: new Date().toISOString(), answered_at: null };
  const { data: saved, error } = earlier
    ? await supabaseAdmin
        .from("address_requests")
        .update(row)
        .eq("id", earlier.id)
        .eq("asked_at", earlier.asked_at)
        .eq("status", earlier.status)
        .select("id")
    : await supabaseAdmin
        .from("address_requests")
        .upsert({ ...row, registry_id: list.id, email }, { onConflict: "registry_id,email", ignoreDuplicates: true })
        .select("id");
  if (error) {
    console.error("[address requests] Failed to save a request:", error);
    return { error: SAVE_FAILED };
  }

  const id = saved?.[0]?.id as string | undefined;
  if (id) {
    after(() => notifyAddressRequest({ id, ownerId: list.owner_id, name, email, listTitle: list.title }));
  }
  return { success: true };
}

/** The list's owner sends the guest their address, and can save it to their account. */
export async function sendAddress(id: string, input: { address: string; save?: boolean }): Promise<Result> {
  const { user, error: authError } = await requireAccount();
  if (!user) return { error: authError };
  if (!isUuid(id)) return { error: GONE };

  const address = cleanAddress(input?.address);
  const problem = addressProblem(address);
  if (problem) return { error: problem };

  const request = await getAddressRequest(id, user.id);
  if (!request) return { error: GONE };
  if (request.status === "sent") return { error: "You already answered this." };

  // A stranger typed this address, and the owner writes what goes to it, so
  // it counts against the owner's daily emails.
  const reservation = await reserveEmails(user.id, "address_reply", 1);
  if (reservation.granted === 0) return { error: noEmailsMessage(reservation) };

  // Claimed first, so two clicks send one email.
  const { data: claimed, error } = await supabaseAdmin
    .from("address_requests")
    .update({ status: "sent", answered_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", request.status)
    .select("id");
  if (error || !claimed?.length) {
    await settleEmails(reservation, 0);
    if (error) console.error("[address requests] Failed to save an answer:", error);
    return { error: error ? SAVE_FAILED : "You already answered this." };
  }

  const sent = await sendAddressToGuest({ request, address });
  if (!sent) {
    await settleEmails(reservation, 0);
    await supabaseAdmin.from("address_requests").update({ status: request.status, answered_at: null }).eq("id", id);
    return { error: "We couldn't send that. Try again in a moment." };
  }

  // The address is on its way, so a failed save here isn't an error to show.
  if (input.save === true) await saveShippingAddress(address);
  revalidatePath("/dashboard");
  return { success: true };
}

/** The owner keeps their address to themselves. The guest isn't told. */
export async function declineAddressRequest(id: string): Promise<Result> {
  const { user, error: authError } = await requireAccount();
  if (!user) return { error: authError };
  const request = isUuid(id) ? await getAddressRequest(id, user.id) : null;
  if (!request) return { error: GONE };

  const { error } = await supabaseAdmin
    .from("address_requests")
    .update({ status: "declined", answered_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "open");
  if (error) {
    console.error("[address requests] Failed to decline a request:", error);
    return { error: SAVE_FAILED };
  }
  revalidatePath("/dashboard");
  return { success: true };
}

/** Saves the account's own address, or clears it when it's empty. */
export async function saveShippingAddress(address: string): Promise<Result> {
  const { user, error: authError } = await requireAccount();
  if (!user) return { error: authError };

  const cleaned = cleanAddress(address);
  const problem = cleaned ? addressProblem(cleaned) : null;
  if (problem) return { error: problem };

  const { error } = await supabaseAdmin
    .from("profiles")
    .update({ shipping_address: cleaned || null })
    .eq("id", user.id);
  if (error) {
    console.error("[address requests] Failed to save an account's address:", error);
    return { error: SAVE_FAILED };
  }
  revalidatePath("/dashboard/account");
  return { success: true };
}
