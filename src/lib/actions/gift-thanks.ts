"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { track } from "@/lib/analytics-server";
import { noEmailsMessage, reserveEmails, settleEmails } from "@/lib/email-budget";
import { sendGiftThanksEmail } from "@/lib/email";
import { cleanThanks, type GiftThanks } from "@/lib/gift-thanks";
import { giftToThank } from "@/lib/gift-thanks-server";
import { accountsByEmail } from "@/lib/guest-follows";
import { giftThanksPush } from "@/lib/push";
import { sendPush } from "@/lib/push-server";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";

// A list's manager thanks someone for a gift (src/lib/gift-thanks.ts). The
// giver typed their address on the list's page, or a manager typed it when
// marking the gift, and the manager writes what goes to it, so the email
// counts against the manager's daily emails.

const ALREADY = "Someone already said thanks for this gift. Reload the page to see it.";

/** Sends the giver a heart, with `body` if there is one. Each gift gets one. */
export async function sendGiftThanks(
  purchaseId: string,
  registryId: string,
  input: { body?: string | null },
): Promise<{ error: string } | { error: null; thanks: GiftThanks }> {
  const { user, error: authError } = await requireAccount();
  if (!user) return { error: authError };
  const cleaned = cleanThanks(input?.body);
  if ("error" in cleaned) return { error: cleaned.error };
  const gift = await giftToThank(purchaseId, registryId, user);
  if (!gift) return { error: "This gift can't be thanked from here. Reload the page and try again." };

  const reservation = await reserveEmails(user.id, "gift_thanks", 1);
  if (reservation.granted === 0) return { error: noEmailsMessage(reservation) };

  // Saved first, so two clicks, or two managers at once, send one email.
  const { data: saved, error } = await supabaseAdmin
    .from("gift_thanks")
    .insert({ purchase_id: gift.id, author_id: user.id, name: gift.senderName, body: cleaned.body })
    .select("created_at")
    .single();
  if (error || !saved) {
    await settleEmails(reservation, 0);
    // 23505: this gift has its thank-you.
    if (error?.code === "23505") return { error: ALREADY };
    console.error("[gift thanks] Failed to save:", error);
    return { error: "We couldn't send that. Try again in a moment." };
  }

  if (!(await sendGiftThanksEmail({ gift, body: cleaned.body, replyTo: user.email ?? null }))) {
    await settleEmails(reservation, 0);
    await supabaseAdmin.from("gift_thanks").delete().eq("purchase_id", gift.id).eq("author_id", user.id);
    return { error: "We couldn't send that. Try again in a moment." };
  }

  track("gift_thanked", { userId: user.id }, { with_words: cleaned.body !== null });
  // The push opens Saved → Given, which leaves out gifts a manager marked.
  if (!gift.recorded) after(async () => {
    const address = gift.giverEmail.toLowerCase();
    const giver = (await accountsByEmail([address])).get(address);
    if (giver && giver !== user.id) {
      await sendPush([giver], giftThanksPush(gift.senderName, gift.giftTitle, cleaned.body), "gift_thanks");
    }
  });
  revalidatePath(`/dashboard/registry/${registryId}`);
  return {
    error: null,
    thanks: { name: gift.senderName, body: cleaned.body, created_at: saved.created_at as string, mine: true },
  };
}
