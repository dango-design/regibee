// Server-only: the group gift emails (src/lib/group-gifts.ts). They go through
// mailer.ts, which uses Resend, or Mailpit in the end-to-end tests. The email
// the list's owner gets when the gift is bought is main's usual one, sent by
// sendGiftConfirmedEmails in src/lib/gift-reservations-server.ts.

import { sendEmail } from "@/lib/mailer";
import { visitorEmailAllowance, type EmailAllowance } from "@/lib/email-budget";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { groupGiftUrl } from "@/lib/group-gifts";
import { formatAmount } from "@/lib/money";
import { groupGiftRecipientName, loadGroupGift, type LoadedGroupGift } from "@/lib/group-gifts-server";
import {
  groupGiftBoughtHtml,
  groupGiftCalledOffHtml,
  groupGiftFundedHtml,
  groupGiftNewPledgeHtml,
  groupGiftPledgedHtml,
  groupGiftStartedHtml,
} from "@/lib/group-gift-email-templates";

const FROM = "Regibee <notifications@regibee.com>";

// Resend's free testing sender can only deliver to the account email.
const TEST_RECIPIENT_OVERRIDE = process.env.RESEND_TEST_RECIPIENT;

function siteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
}

async function emailOf(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
  return data?.user?.email ?? null;
}

function detailsOf(loaded: LoadedGroupGift) {
  return {
    itemTitle: loaded.item?.title ?? "the gift",
    recipientName: groupGiftRecipientName(loaded.registry),
    goal: loaded.gift.goal_amount != null ? Number(loaded.gift.goal_amount) : null,
    shareUrl: groupGiftUrl(siteUrl(), loaded.gift.token),
  };
}

async function send(to: string, subject: string, html: string, what: string) {
  try {
    await sendEmail({ from: FROM, to: TEST_RECIPIENT_OVERRIDE || to, subject, html });
  } catch (err) {
    console.error(`[email] Failed to send the group gift ${what} email:`, err);
  }
}

/** Like send, when the allowance has room for one more. */
async function sendAllowed(allow: EmailAllowance, ...args: Parameters<typeof send>) {
  if ((await allow(1)) < 1) return;
  await send(...args);
}

/** Gives the organizer the link to share, right after they start. */
export async function sendGroupGiftStartedEmail(giftToken: string) {
  const loaded = await loadGroupGift(giftToken);
  if (!loaded) return;
  const to = await emailOf(loaded.gift.organizer_id);
  if (!to) return;
  const { itemTitle, recipientName, goal, shareUrl } = detailsOf(loaded);
  await send(
    to,
    `Your group gift for ${recipientName}: "${itemTitle}"`,
    groupGiftStartedHtml({
      organizerName: loaded.organizerName,
      itemTitle,
      recipientName,
      goal: goal ? formatAmount(goal) : null,
      paybackNote: loaded.gift.payback_note,
      shareUrl,
    }),
    "started",
  );
}

/**
 * After someone chips in: their own link, by email, and a note to the
 * organizer. The organizer chipping in on their own gift gets neither. Both
 * count against the group gift's visitor email limit, whose size the
 * organizer's level sets. `confirmation` is the pledger's own, which
 * pledgeToGroupGift already took.
 */
export async function sendPledgeEmails(giftToken: string, pledgeId: string, confirmation: EmailAllowance) {
  const loaded = await loadGroupGift(giftToken);
  const pledge = loaded?.pledges.find((p) => p.id === pledgeId);
  if (!loaded || !pledge) return;
  if (pledge.user_id && pledge.user_id === loaded.gift.organizer_id) return;
  const { itemTitle, recipientName, goal, shareUrl } = detailsOf(loaded);
  const amount = formatAmount(Number(pledge.amount));
  const pledged = loaded.pledges.reduce((sum, p) => sum + Number(p.amount), 0);
  const progress = goal
    ? `${formatAmount(pledged)} of ${formatAmount(goal)}`
    : `${formatAmount(pledged)} so far`;
  const organizerEmail = await emailOf(loaded.gift.organizer_id);
  const allow = visitorEmailAllowance({ pageId: loaded.gift.id, ownerId: loaded.gift.organizer_id }, "pledge");

  await Promise.all([
    pledge.email
      ? sendAllowed(
          confirmation,
          pledge.email,
          `You're chipping in ${amount} for "${itemTitle}"`,
          groupGiftPledgedHtml({
            pledgerName: pledge.name,
            organizerName: loaded.organizerName,
            itemTitle,
            recipientName,
            amount,
            paybackNote: loaded.gift.payback_note,
            pledgeUrl: groupGiftUrl(siteUrl(), loaded.gift.token, pledge.token),
          }),
          "pledged",
        )
      : Promise.resolve(),
    organizerEmail
      ? sendAllowed(
          allow,
          organizerEmail,
          `${pledge.name} is chipping in ${amount} for "${itemTitle}"`,
          groupGiftNewPledgeHtml({
            organizerName: loaded.organizerName,
            pledgerName: pledge.name,
            amount,
            itemTitle,
            progress,
            shareUrl,
          }),
          "new pledge",
        )
      : Promise.resolve(),
  ]);

  // The first time pledges reach the goal, the organizer hears it's time to
  // buy. Claimed first, so a pledge taken back and added again sends one.
  if (goal && pledged >= goal && organizerEmail) {
    const { data: claimed } = await supabaseAdmin
      .from("group_gifts")
      .update({ funded_emailed_at: new Date().toISOString() })
      .eq("id", loaded.gift.id)
      .is("funded_emailed_at", null)
      .select("id");
    if (claimed && claimed.length > 0) {
      await sendAllowed(
        allow,
        organizerEmail,
        `You've reached your goal for "${itemTitle}"`,
        groupGiftFundedHtml({
          organizerName: loaded.organizerName,
          itemTitle,
          recipientName,
          progress: `${formatAmount(pledged)} of ${formatAmount(goal)}`,
          shareUrl,
        }),
        "funded",
      );
    }
  }
}

/** Tells everyone who chipped in that the organizer bought it. */
export async function sendGroupGiftBoughtEmails(giftToken: string) {
  const loaded = await loadGroupGift(giftToken);
  if (!loaded) return;
  const { itemTitle, recipientName } = detailsOf(loaded);
  await Promise.all(
    loaded.pledges
      .filter((p) => p.email && p.user_id !== loaded.gift.organizer_id)
      .map((p) =>
        send(
          p.email!,
          `The group gift of "${itemTitle}" is bought`,
          groupGiftBoughtHtml({
            pledgerName: p.name,
            organizerName: loaded.organizerName,
            itemTitle,
            recipientName,
            amount: formatAmount(Number(p.amount)),
            paid: Boolean(p.paid_at),
            paybackNote: loaded.gift.payback_note,
            pledgeUrl: groupGiftUrl(siteUrl(), loaded.gift.token, p.token),
          }),
          "bought",
        ),
      ),
  );
}

/** Tells everyone who chipped in that the organizer called it off. */
export async function sendGroupGiftCalledOffEmails(giftToken: string) {
  const loaded = await loadGroupGift(giftToken);
  if (loaded) await sendCalledOffEmails(loaded);
}

/**
 * The called-off emails for a group gift already loaded. Account deletion
 * loads it first, since the group gift goes with the organizer's account
 * (src/lib/account-deletion.ts).
 */
export async function sendCalledOffEmails(loaded: LoadedGroupGift, opts: { accountClosed?: boolean } = {}) {
  const { itemTitle, recipientName } = detailsOf(loaded);
  // A private list opens only for its managers, so it gets no link.
  const { data: list } = await supabaseAdmin
    .from("registries")
    .select("slug, is_private")
    .eq("id", loaded.registry.id)
    .maybeSingle();
  const listUrl = list && !list.is_private ? `${siteUrl()}/r/${list.slug}` : null;
  await Promise.all(
    loaded.pledges
      .filter((p) => p.email && p.user_id !== loaded.gift.organizer_id)
      .map((p) =>
        send(
          p.email!,
          `The group gift of "${itemTitle}" was called off`,
          groupGiftCalledOffHtml({
            pledgerName: p.name,
            organizerName: loaded.organizerName,
            itemTitle,
            recipientName,
            paid: Boolean(p.paid_at),
            listUrl,
            accountClosed: opts.accountClosed,
          }),
          "called off",
        ),
      ),
  );
}
