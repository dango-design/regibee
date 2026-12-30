import { guestEmailTags, invitationTags, openPixelUrl, replyEmailTags, replyPixelUrl, withOpenPixel } from "./email-tracking";
import { withoutStopped } from "./email-bounces-server";
import { getMailer, sendEmail } from "./mailer";
import { refusedForLimit, sendFailedMessage } from "./email-failure";
import { eventIcs } from "./event-ics";
import { parseGiftEmails, type GiftEmails } from "./gift-emails";
import { dayBeforePush, eventCancelledPush, eventChangePush, eventSendPush, guestMessagePush, signupRemovedPush } from "./push";
import { pushToGuests, type GuestPush, type PushGuest } from "./guest-push-server";
import type { PushKind } from "./push-log";
import { sendPush } from "./push-server";
import { supabaseAdmin } from "./supabase-admin";
import { formatPrice } from "./money";
import type { GiftSight } from "./gift-sight";
import { SECRET_GIVER_NAME, giftStatusHiddenFrom, holdLength, reservationsHiddenFrom } from "./gifts";
import { listsForItems } from "./list-items";
import {
  itemReservedBuyerHtml,
  itemReservationReminderBuyerHtml,
  itemReservationEndedBuyerHtml,
  itemReservationCancelledBuyerHtml,
  itemGivenBuyerHtml,
  itemCoveredBuyerHtml,
  cashFundContributionBuyerHtml,
  itemGivenOwnerHtml,
  itemCoveredOwnerHtml,
  cashFundContributionOwnerHtml,
  newSuggestionOwnerHtml,
  addressRequestOwnerHtml,
  addressSentGuestHtml,
  giftThanksHtml,
  commentRepliesHtml,
  giftsRevealedOwnerHtml,
  giftsShownHostHtml,
  managerInviteHtml,
  managerInviteSubject,
  followRequestHtml,
  followInviteHtml,
  followInviteSubject,
  birthdayReminderHtml,
  birthdayReminderSubject,
  type BirthdayReminderEntry,
  completionDiscountOwnerHtml,
  eventInvitationHtml,
  type InvitationSend,
  rsvpGuestConfirmationHtml,
  rsvpHostNotificationHtml,
  guestMessageHtml,
  eventChangedHtml,
  dayBeforeReminderHtml,
  eventCancelledHtml,
  eventCancelledSubject,
  signupRemovedHtml,
  waitlistAdmittedHtml,
  joinRequestHostHtml,
  emailChangeHostHtml,
  joinRequestApprovedHtml,
  joinRequestDeclinedHtml,
  giftRemovedBuyerHtml,
  followApprovedHtml,
  welcomeHtml,
  type EmailAccountOffer,
  type EventEmailDetails,
} from "./email-templates";
import { accountOffer, accountSignupHref, rsvpPromptContext, type AccountPromptContext } from "./account-prompt";
import { displayName, profilePath } from "./profile-link";
import { honoreeDisplayName } from "./registry-copy";
import {
  eventLocationText,
  formatEventDate,
  formatEventTime,
  googleCalendarUrl,
  mapsUrl,
  type EventDetails,
  type GiftExchange,
} from "./events";
import { hidesAddressUntilSignup, withAddressFor } from "./signups";
import { privateDetailsHidden, rsvpClosedReason, seesFullAddress, withPrivateDetailsFor } from "./event-rsvp-rules";
import { addDays, dayBeforeSubject, type ChangedPart } from "./event-updates";
import type { DayBeforeReply } from "./message-timeline";
import { eventEmailColors } from "./event-email-colors";
import { designCardUrl } from "./share-links-server";
import { FROM, fromHost, hostReplyTo } from "./email-senders";
import { defaultSendSubject, greetingName, sendFromName, sendGiftsPath, sendSubject, type SendKind } from "./event-sends";
import type { EmailAllowance } from "./email-budget";
import { addressRequestPath } from "./address-requests";
import type { AddressRequest } from "./address-requests-server";
import { replySubject } from "./event-guest-list";
import { thanksSubject } from "./gift-thanks";
import type { GiftToThank } from "./gift-thanks-server";

/**
 * The List-Unsubscribe header for an email the person can turn off. Mail apps
 * show an Unsubscribe link next to the sender that opens `settingsUrl`, the
 * page with the switch.
 */
function unsubscribeHeaders(settingsUrl: string): { headers: Record<string, string> } {
  return { headers: { "List-Unsubscribe": `<${settingsUrl}>` } };
}

/**
 * Set on the emails a visitor sets off on a list, event or group gift, so
 * they count against that page's allowance (visitorEmailAllowance in
 * email-budget.ts). Without it, the email isn't limited.
 */
interface Limited {
  allow?: EmailAllowance;
}

/**
 * How many of `wanted` emails may go out: all of them when there's no
 * allowance. `to` is the address a visitor typed, for the one email to it.
 */
async function allowedCount(allow: EmailAllowance | undefined, wanted: number, to?: string): Promise<number> {
  return allow ? allow(wanted, to) : wanted;
}

// Resend's free testing sender can only deliver to the account email.
// Set this env var to override the recipient for testing.
const TEST_RECIPIENT_OVERRIDE = process.env.RESEND_TEST_RECIPIENT;

interface ManagerEmailInfo {
  userId: string;
  email: string;
  name: string;
  registryTitle: string;
  registryId: string;
  /** Every list the email is about that they manage, registryId first. */
  managedIds: string[];
  parentNames: string;
  /** How they hear about gifts by email (profiles.gift_emails). */
  giftEmails: GiftEmails;
  /**
   * The list's owner sees what's been gifted but not who gave it (the
   * "gifted" level, src/lib/gifts.ts): their gift emails and pushes say
   * "Someone" and leave out the giver's message.
   */
  anonymous?: boolean;
}

/** Who a gift is from, for an owner who sees what's been gifted but not who gave it. */
const UNNAMED_GIVER = "Someone";

/** The giver's name as this manager may see it. */
function giverFor(manager: Pick<ManagerEmailInfo, "anonymous">, name: string): string {
  return manager.anonymous ? UNNAMED_GIVER : name;
}

/**
 * A gift's push, with the giver's name for those who see it and "Someone" for
 * the others. Each opens the list the person's email names.
 */
function sendGiftPush(
  managers: ManagerEmailInfo[],
  giver: string,
  message: (giver: string, list: Pick<ManagerEmailInfo, "registryId" | "registryTitle">) => { title: string; body: string; path: string },
  kind: Parameters<typeof sendPush>[2],
) {
  const groups = new Map<string, ManagerEmailInfo[]>();
  for (const manager of managers) {
    const key = `${manager.registryId} ${manager.anonymous ? "unnamed" : "named"}`;
    groups.set(key, [...(groups.get(key) ?? []), manager]);
  }
  return Promise.all(
    [...groups.values()].map((group) =>
      sendPush(
        group.map((m) => m.userId),
        message(giverFor(group[0], giver), group[0]),
        kind,
      ),
    ),
  );
}

/**
 * Everyone to tell about something on a list: its managers, or the managers of
 * every list an item is on, since a gift shows on all of them. Each person
 * comes once, with a list they manage: the one the gift was given through when
 * they manage that one, then the item's home list, then any other.
 */
async function getRegistryManagerEmails(opts: {
  itemId?: string;
  /** With itemId: the gift, whose given_on_list comes first. */
  purchaseId?: string;
  fundId?: string;
  registryId?: string;
  /**
   * The email is about a gift: a reservation, a purchase or a pledge. An
   * owner who hides what's been reserved from themselves doesn't get these.
   * Co-managers still do.
   */
  giftNews?: boolean;
}): Promise<ManagerEmailInfo[] | null> {
  let registryIds: string[] = opts.registryId ? [opts.registryId] : [];

  if (opts.itemId) {
    const [lists, { data: gift }] = await Promise.all([
      listsForItems([opts.itemId]),
      opts.purchaseId
        ? supabaseAdmin.from("purchases").select("given_on_list").eq("id", opts.purchaseId).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    registryIds = lists.get(opts.itemId) ?? [];
    const givenOn = gift?.given_on_list as string | null | undefined;
    if (givenOn && registryIds.includes(givenOn)) registryIds = [givenOn, ...registryIds.filter((id) => id !== givenOn)];
  } else if (opts.fundId) {
    const { data } = await supabaseAdmin
      .from("cash_funds")
      .select("registry_id")
      .eq("id", opts.fundId)
      .single();
    registryIds = data?.registry_id ? [data.registry_id as string] : [];
  }

  if (registryIds.length === 0) return null;

  const [{ data: rows }, { data: managers }] = await Promise.all([
    supabaseAdmin
      .from("registries")
      .select("id, title, parent_names, honoree_names, owner_id, settings")
      .in("id", registryIds),
    supabaseAdmin.from("registry_managers").select("registry_id, user_id").in("registry_id", registryIds),
  ]);
  const registries = registryIds
    .map((id) => (rows ?? []).find((r) => r.id === id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r));
  if (registries.length === 0) return null;

  // The lists each person manages, in the order above.
  const listsOf = new Map<string, typeof registries>();
  for (const registry of registries) {
    const userIds = (managers ?? []).filter((m) => m.registry_id === registry.id).map((m) => m.user_id as string);
    // Fall back to the registry owner if registry_managers has no rows
    for (const uid of userIds.length > 0 ? userIds : [registry.owner_id as string]) {
      listsOf.set(uid, [...(listsOf.get(uid) ?? []), registry]);
    }
  }

  // Look up each manager's email and name
  const results: ManagerEmailInfo[] = [];
  for (const [uid, managed] of listsOf) {
    // If any of an owner's lists with the item hides what's been taken, the
    // owner isn't told. If any hides only who gave it, they're told without
    // the name. A co-manager isn't told while an event holds a list they
    // manage (heldFromManagers).
    const manages = (r: (typeof registries)[number]) => managed.includes(r);
    if (opts.giftNews && registries.some((r) => giftStatusHiddenFrom(r, uid, manages(r)))) continue;
    const anonymous = Boolean(opts.giftNews) && registries.some((r) => reservationsHiddenFrom(r, uid, manages(r)));
    const [{ data: userData }, { data: profile }] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(uid),
      supabaseAdmin.from("profiles").select("full_name, gift_emails").eq("id", uid).single(),
    ]);
    if (userData?.user?.email) {
      const registry = managed[0];
      const parentNames = registry.honoree_names || registry.parent_names || "there";
      results.push({
        userId: uid,
        email: userData.user.email,
        name: profile?.full_name || parentNames,
        registryTitle: registry.title,
        registryId: registry.id,
        managedIds: managed.map((r) => r.id as string),
        parentNames,
        giftEmails: parseGiftEmails(profile?.gift_emails),
        ...(anonymous ? { anonymous: true } : {}),
      });
    }
  }

  return results.length > 0 ? results : null;
}

/**
 * A list's managers, with each one's address, name and gift email choice,
 * for the daily gift emails (src/lib/gift-digest-server.ts). Owners who hide
 * what's been reserved are left out.
 */
export async function giftNewsManagers(registryId: string) {
  return (await getRegistryManagerEmails({ registryId, giftNews: true })) ?? [];
}

interface PaymentMethods {
  venmo?: string;
  paypal?: string;
  zelle?: string;
}

/**
 * What a guest is told about the list their gift is on. For an item, pass the
 * list the guest was on (giftListId in src/lib/gift-reservations-server.ts):
 * an item can be on several of its owner's lists.
 */
async function getRegistryInfoForBuyer(opts: { listId: string } | { fundId: string }): Promise<{ parentName: string; registryTitle: string; shippingAddress?: string; paymentMethods?: PaymentMethods; slug: string } | null> {
  let registryId: string | undefined;

  if ("listId" in opts) {
    registryId = opts.listId;
  } else {
    const { data } = await supabaseAdmin
      .from("cash_funds")
      .select("registry_id")
      .eq("id", opts.fundId)
      .single();
    registryId = data?.registry_id;
  }

  if (!registryId) return null;

  const { data: registry } = await supabaseAdmin
    .from("registries")
    .select("title, parent_names, honoree_names, settings, slug")
    .eq("id", registryId)
    .single();

  if (!registry) return null;

  const settings = registry.settings as Record<string, unknown> | null;
  const shippingAddress = (settings?.shipping_address as string) || undefined;
  const pm = settings?.payment_methods as PaymentMethods | undefined;
  const paymentMethods = pm && (pm.venmo || pm.paypal || pm.zelle) ? pm : undefined;

  return {
    parentName: honoreeDisplayName(registry),
    registryTitle: registry.title,
    shippingAddress,
    paymentMethods,
    slug: registry.slug,
  };
}

type ReservationEmailOpts = Parameters<typeof itemReservedBuyerHtml>[0] & { buyerEmail: string } & Limited;

/** Tells a guest their reservation is held, with the address and links to finish. */
export async function confirmItemReserved(opts: ReservationEmailOpts) {
  try {
    if ((await allowedCount(opts.allow, 1, opts.buyerEmail)) < 1) return;
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.buyerEmail,
      subject: `You reserved "${opts.itemTitle}". It's held for ${holdLength(opts.holdHours)}`,
      html: itemReservedBuyerHtml(opts),
    });
  } catch (err) {
    console.error("[email] Failed to send buyer item reserved email:", err);
  }
}

/** Reminds a guest that their reservation runs out soon. */
export async function remindItemReservation(
  opts: Parameters<typeof itemReservationReminderBuyerHtml>[0] & { buyerEmail: string } & Limited
) {
  try {
    if ((await allowedCount(opts.allow, 1, opts.buyerEmail)) < 1) return;
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.buyerEmail,
      subject: `Your reservation of "${opts.itemTitle}" ends soon`,
      html: itemReservationReminderBuyerHtml(opts),
    });
  } catch (err) {
    console.error("[email] Failed to send reservation reminder:", err);
  }
}

/** Tells a guest their reservation ran out and the item went back on the list. */
export async function notifyItemReservationEnded(
  opts: Parameters<typeof itemReservationEndedBuyerHtml>[0] & { buyerEmail: string } & Limited
) {
  try {
    if ((await allowedCount(opts.allow, 1, opts.buyerEmail)) < 1) return;
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.buyerEmail,
      subject: `Your reservation of "${opts.itemTitle}" ended`,
      html: itemReservationEndedBuyerHtml(opts),
    });
  } catch (err) {
    console.error("[email] Failed to send reservation ended email:", err);
  }
}

/** Tells a guest a list's manager cancelled their reservation. */
export async function notifyItemReservationCancelled(
  opts: Parameters<typeof itemReservationCancelledBuyerHtml>[0] & { buyerEmail: string } & Limited
) {
  try {
    if ((await allowedCount(opts.allow, 1, opts.buyerEmail)) < 1) return;
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.buyerEmail,
      subject: `Your reservation of "${opts.itemTitle}" was cancelled`,
      html: itemReservationCancelledBuyerHtml(opts),
    });
  } catch (err) {
    console.error("[email] Failed to send reservation cancelled email:", err);
  }
}

/**
 * The line in a guest's confirmation that offers a free account. Null for
 * someone who has one, where the offer says nothing in an email, and when the
 * check fails.
 */
async function accountOfferFor(
  context: AccountPromptContext,
  email: string,
  name: string | null,
): Promise<EmailAccountOffer | null> {
  const offer = accountOffer(context);
  if (!offer.emailLine || !offer.startAt) return null;
  const { data: accountId, error } = await supabaseAdmin.rpc("account_id_for_email", { p_email: email });
  if (error || accountId) return null;
  return {
    ...offer.emailLine,
    signupUrl: `${siteUrl()}${accountSignupHref(offer.startAt, context === "gift" ? "email_gift" : "email_rsvp", email, name)}`,
  };
}

/** Thanks a guest once they say they bought the item. */
export async function confirmItemGiven(
  opts: Parameters<typeof itemGivenBuyerHtml>[0] & { buyerEmail: string } & Limited
) {
  try {
    if ((await allowedCount(opts.allow, 1, opts.buyerEmail)) < 1) return;
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.buyerEmail,
      subject: `Your gift is confirmed — "${opts.itemTitle}"`,
      html: itemGivenBuyerHtml({ ...opts, accountOffer: await accountOfferFor("gift", opts.buyerEmail, opts.buyerName) }),
    });
  } catch (err) {
    console.error("[email] Failed to send buyer gift confirmation:", err);
  }
}

/** Thanks a guest for sending the money for an item the owners bought, with a link to undo it. */
export async function confirmItemCovered(
  opts: Parameters<typeof itemCoveredBuyerHtml>[0] & { buyerEmail: string } & Limited
) {
  try {
    if ((await allowedCount(opts.allow, 1, opts.buyerEmail)) < 1) return;
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.buyerEmail,
      subject: `Your gift is confirmed — "${opts.itemTitle}"`,
      html: itemCoveredBuyerHtml({ ...opts, accountOffer: await accountOfferFor("gift", opts.buyerEmail, opts.buyerName) }),
    });
  } catch (err) {
    console.error("[email] Failed to send buyer item covered confirmation:", err);
  }
}

export async function confirmCashFundContribution(opts: {
  buyerEmail: string;
  buyerName: string;
  fundTitle: string;
  amount: number;
  parentName: string;
  sight: GiftSight | null;
  registryTitle: string;
  paymentMethods?: { venmo?: string; paypal?: string; zelle?: string };
  registryUrl?: string;
} & Limited) {
  try {
    if ((await allowedCount(opts.allow, 1, opts.buyerEmail)) < 1) return;
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.buyerEmail,
      subject: `Your contribution is confirmed — "${opts.fundTitle}"`,
      html: cashFundContributionBuyerHtml({ ...opts, accountOffer: await accountOfferFor("gift", opts.buyerEmail, opts.buyerName) }),
    });
  } catch (err) {
    console.error("[email] Failed to send buyer cash fund confirmation:", err);
  }
}

export { getRegistryInfoForBuyer };

/**
 * Tells a guest their gift went with an item the owners deleted. It goes to
 * an address the guest gave, so it doesn't count against any limit.
 */
export async function sendGiftRemovedEmail(opts: {
  buyerName: string;
  buyerEmail: string;
  bought: boolean;
  itemTitle: string;
  parentName: string;
  registryTitle: string;
  listUrl: string | null;
}) {
  try {
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.buyerEmail,
      subject: `"${opts.itemTitle}" was taken off ${opts.registryTitle}`,
      html: giftRemovedBuyerHtml(opts),
    });
  } catch (err) {
    console.error("[email] Failed to send a gift removed email:", err);
  }
}

/**
 * Splits a gift's managers by how they want to hear about it. Those who
 * chose a daily summary get a row in gift_email_digest for the daily job
 * (src/lib/gift-digest-server.ts); those who turned gift emails off get
 * nothing. Returns the ones to email now. Without a purchase id there's
 * nothing to queue, so everyone but "off" is emailed now.
 */
async function managersToEmailNow(
  managers: ManagerEmailInfo[],
  gift: { purchaseId?: string; kind: "given" | "covered" | "fund"; shownName: string },
): Promise<ManagerEmailInfo[]> {
  const daily = gift.purchaseId ? managers.filter((m) => m.giftEmails === "daily") : [];
  if (daily.length > 0) {
    const { error } = await supabaseAdmin.from("gift_email_digest").upsert(
      daily.map((m) => ({
        user_id: m.userId,
        registry_id: m.registryId,
        purchase_id: gift.purchaseId,
        kind: gift.kind,
        shown_name: giverFor(m, gift.shownName).slice(0, 120),
      })),
      { onConflict: "user_id,purchase_id", ignoreDuplicates: true },
    );
    // Not queued, so better to email them now than not at all.
    if (error) {
      console.error("[email] Failed to queue gifts for the daily summary:", error);
      return managers.filter((m) => m.giftEmails !== "off");
    }
  }
  return managers.filter((m) => m.giftEmails === "instant" || (m.giftEmails === "daily" && !gift.purchaseId));
}

/** Tells the owners and managers that a guest bought an item. */
export async function notifyItemGiven(opts: {
  itemId: string;
  /** The gift, so a manager who chose a daily summary gets it there. */
  purchaseId?: string;
  itemTitle: string;
  buyerName: string;
  /** A Secret Santa's gift: the owners see "Secret Santa", not the name. */
  hideGiver?: boolean;
  quantity: number;
  /** The item's photo, as a full URL, and its price, for the email's item card. */
  itemImageUrl?: string | null;
  itemPrice?: number | null;
  message?: string | null;
  /** Set when this gift may have unlocked a store's welcome box. */
  welcomeBox?: { storeName: string; boxName: string; registryId: string } | null;
} & Limited) {
  try {
    const managers = await getRegistryManagerEmails({ itemId: opts.itemId, purchaseId: opts.purchaseId, giftNews: true });
    if (!managers) return;
    const buyerName = opts.hideGiver ? SECRET_GIVER_NAME : opts.buyerName;
    const now = await managersToEmailNow(managers, { purchaseId: opts.purchaseId, kind: "given", shownName: buyerName });
    const allowed = now.slice(0, await allowedCount(opts.allow, now.length));

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const dashboardLink = (m: ManagerEmailInfo) => `${siteUrl}/dashboard/registry/${m.registryId}?highlight=${opts.itemId}`;
    // Only for people who manage the baby registry the box belongs to.
    const welcomeBoxFor = (m: ManagerEmailInfo) =>
      opts.welcomeBox && m.managedIds.includes(opts.welcomeBox.registryId)
        ? {
            storeName: opts.welcomeBox.storeName,
            boxName: opts.welcomeBox.boxName,
            perksLink: `${siteUrl}/dashboard/registry/${opts.welcomeBox.registryId}?tab=perks`,
          }
        : null;

    // The same people get a push on their phones, past the email limit too:
    // pushes cost nothing. getRegistryManagerEmails already left out an owner
    // who hides what's been reserved.
    const push = sendGiftPush(
      managers,
      buyerName,
      (giver, list) => ({ title: `🎁 ${giver} bought “${opts.itemTitle}”`, body: list.registryTitle, path: `/registry/${list.registryId}` }),
      "item_given",
    );

    await Promise.all([
      push,
      ...allowed.map((m) =>
        sendEmail({
          from: FROM,
          to: TEST_RECIPIENT_OVERRIDE || m.email,
          subject: `🎁 ${giverFor(m, buyerName)} bought "${opts.itemTitle}"`,
          ...unsubscribeHeaders(`${siteUrl}/dashboard/account#gift-emails`),
          html: itemGivenOwnerHtml({
            settingsUrl: `${siteUrl}/dashboard/account#gift-emails`,
            ownerName: m.name,
            registryTitle: m.registryTitle,
            buyerName: giverFor(m, buyerName),
            itemTitle: opts.itemTitle,
            quantity: opts.quantity,
            itemImageUrl: opts.itemImageUrl,
            itemPrice: opts.itemPrice,
            message: m.anonymous ? null : opts.message,
            dashboardLink: dashboardLink(m),
            welcomeBox: welcomeBoxFor(m),
          }),
        })
      ),
    ]);
  } catch (err) {
    console.error("[email] Failed to send item given notification:", err);
  }
}

/** Tells a registry's managers that store completion discounts may have opened. */
export async function notifyCompletionDiscounts(opts: {
  registryId: string;
  stores: { name: string; amount: string }[];
}) {
  try {
    const managers = await getRegistryManagerEmails({ registryId: opts.registryId });
    if (!managers) return;

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const perksLink = `${siteUrl}/dashboard/registry/${opts.registryId}?tab=perks`;
    const subject =
      opts.stores.length === 1
        ? `Your ${opts.stores[0].name} completion discount may be open`
        : "Your store completion discounts may be open";

    await Promise.all(
      managers.map((m) =>
        sendEmail({
          from: FROM,
          to: TEST_RECIPIENT_OVERRIDE || m.email,
          subject,
          ...unsubscribeHeaders(perksLink),
          html: completionDiscountOwnerHtml({
            ownerName: m.name,
            registryTitle: m.registryTitle,
            stores: opts.stores,
            perksLink,
          }),
        })
      )
    );
  } catch (err) {
    console.error("[email] Failed to send completion discount reminder:", err);
  }
}

export async function notifyCashFundContribution(opts: {
  fundId: string;
  /** The gift, so a manager who chose a daily summary gets it there. */
  purchaseId?: string;
  fundTitle: string;
  buyerName: string;
  /** A Secret Santa's gift: the owners see "Secret Santa", not the name. */
  hideGiver?: boolean;
  amount: number;
  message?: string | null;
} & Limited) {
  try {
    const managers = await getRegistryManagerEmails({ fundId: opts.fundId, giftNews: true });
    if (!managers) return;
    const buyerName = opts.hideGiver ? SECRET_GIVER_NAME : opts.buyerName;
    const now = await managersToEmailNow(managers, { purchaseId: opts.purchaseId, kind: "fund", shownName: buyerName });
    const allowed = now.slice(0, await allowedCount(opts.allow, now.length));

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const dashboardLink = `${siteUrl}/dashboard/registry/${managers[0].registryId}?highlight=${opts.fundId}`;
    const formatted = formatPrice(opts.amount);

    // A push too, as for notifyItemGiven.
    const push = sendGiftPush(
      managers,
      buyerName,
      (giver) => ({
        title: `💵 ${giver} contributed ${formatted} to “${opts.fundTitle}”`,
        body: managers[0].registryTitle,
        path: `/registry/${managers[0].registryId}`,
      }),
      "fund_contribution",
    );

    await Promise.all([
      push,
      ...allowed.map((m) =>
        sendEmail({
          from: FROM,
          to: TEST_RECIPIENT_OVERRIDE || m.email,
          subject: `💵 ${giverFor(m, buyerName)} contributed ${formatted} to "${opts.fundTitle}"`,
          ...unsubscribeHeaders(`${siteUrl}/dashboard/account#gift-emails`),
          html: cashFundContributionOwnerHtml({
            settingsUrl: `${siteUrl}/dashboard/account#gift-emails`,
            ownerName: m.name,
            registryTitle: m.registryTitle,
            buyerName: giverFor(m, buyerName),
            fundTitle: opts.fundTitle,
            amount: opts.amount,
            message: m.anonymous ? null : opts.message,
            dashboardLink,
          }),
        })
      ),
    ]);
  } catch (err) {
    console.error("[email] Failed to send cash fund notification:", err);
  }
}

/** Tells the owners and managers that a guest sent them the money for an item they bought. */
export async function notifyItemCovered(opts: {
  itemId: string;
  /** The gift, so a manager who chose a daily summary gets it there. */
  purchaseId?: string;
  itemTitle: string;
  buyerName: string;
  /** A Secret Santa's gift: the owners see "Secret Santa", not the name. */
  hideGiver?: boolean;
  quantity: number;
  /** Price times quantity. Null when the item has no price. */
  amount: number | null;
  /** The item's photo, as a full URL. */
  itemImageUrl?: string | null;
  message?: string | null;
} & Limited) {
  try {
    const managers = await getRegistryManagerEmails({ itemId: opts.itemId, purchaseId: opts.purchaseId, giftNews: true });
    if (!managers) return;
    const buyerName = opts.hideGiver ? SECRET_GIVER_NAME : opts.buyerName;
    const now = await managersToEmailNow(managers, { purchaseId: opts.purchaseId, kind: "covered", shownName: buyerName });
    const allowed = now.slice(0, await allowedCount(opts.allow, now.length));

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const dashboardLink = (m: ManagerEmailInfo) => `${siteUrl}/dashboard/registry/${m.registryId}?highlight=${opts.itemId}`;
    const sent = opts.amount != null ? formatPrice(opts.amount) : "money";

    // A push too, as for notifyItemGiven.
    const push = sendGiftPush(
      managers,
      buyerName,
      (giver, list) => ({
        title: `🎉 ${giver} sent you ${sent} for “${opts.itemTitle}”`,
        body: list.registryTitle,
        path: `/registry/${list.registryId}`,
      }),
      "item_covered",
    );

    await Promise.all([
      push,
      ...allowed.map((m) =>
        sendEmail({
          from: FROM,
          to: TEST_RECIPIENT_OVERRIDE || m.email,
          subject: `🎉 ${giverFor(m, buyerName)} sent you ${sent} for "${opts.itemTitle}"`,
          ...unsubscribeHeaders(`${siteUrl}/dashboard/account#gift-emails`),
          html: itemCoveredOwnerHtml({
            settingsUrl: `${siteUrl}/dashboard/account#gift-emails`,
            ownerName: m.name,
            registryTitle: m.registryTitle,
            buyerName: giverFor(m, buyerName),
            itemTitle: opts.itemTitle,
            quantity: opts.quantity,
            amount: opts.amount,
            itemImageUrl: opts.itemImageUrl,
            message: m.anonymous ? null : opts.message,
            dashboardLink: dashboardLink(m),
          }),
        })
      ),
    ]);
  } catch (err) {
    console.error("[email] Failed to send item covered notification:", err);
  }
}

export async function sendManagerInvite(opts: {
  toEmail: string;
  inviterName: string;
  registryTitle: string;
  token: string;
}) {
  try {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const inviteUrl = `${siteUrl}/invite/${opts.token}`;

    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.toEmail,
      subject: managerInviteSubject(opts.inviterName, opts.registryTitle),
      html: managerInviteHtml({
        inviterName: opts.inviterName,
        registryTitle: opts.registryTitle,
        inviteUrl,
      }),
    });
  } catch (err) {
    console.error("[email] Failed to send manager invite:", err);
  }
}

export async function notifyNewSuggestion(opts: {
  registryId: string;
  title: string;
  suggestedByName: string;
  price?: number | null;
  notes?: string | null;
} & Limited) {
  try {
    const managers = await getRegistryManagerEmails({ registryId: opts.registryId });
    if (!managers) return;
    const allowed = managers.slice(0, await allowedCount(opts.allow, managers.length));

    // A push too, past the email limit like a gift's (notifyItemGiven). It
    // opens the list's Suggestions Inbox.
    const push = sendPush(
      managers.map((m) => m.userId),
      {
        title: `💡 ${opts.suggestedByName} suggested “${opts.title}”`,
        body: managers[0].registryTitle,
        path: `/registry/${opts.registryId}/suggestions`,
      },
      "suggestion",
    );

    await Promise.all([
      push,
      ...allowed.map((m) =>
        sendEmail({
          from: FROM,
          to: TEST_RECIPIENT_OVERRIDE || m.email,
          subject: `💡 ${opts.suggestedByName} suggested "${opts.title}"`,
          html: newSuggestionOwnerHtml({
            ownerName: m.name,
            registryTitle: m.registryTitle,
            suggestedByName: opts.suggestedByName,
            title: opts.title,
            price: opts.price,
            notes: opts.notes,
            listUrl: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/dashboard/registry/${m.registryId}`,
          }),
        })
      ),
    ]);
  } catch (err) {
    console.error("[email] Failed to send suggestion notification:", err);
  }
}

/**
 * Asks a list's owner for their address. Only the owner gets it, not their
 * co-managers: it's the owner's address. The caller (askForAddress) has
 * already taken it from the list's daily allowance.
 */
export async function notifyAddressRequest(opts: {
  id: string;
  ownerId: string;
  name: string;
  email: string;
  listTitle: string;
}) {
  try {
    // Older app builds open Home, which lists the request under "Needs you".
    const push = sendPush(
      [opts.ownerId],
      { title: `${opts.name} asked for your address`, body: opts.listTitle, path: "/", opens: addressRequestPath(opts.id) },
      "address_request",
    );
    const { data } = await supabaseAdmin.auth.admin.getUserById(opts.ownerId);
    if (!data?.user?.email) {
      await push;
      return;
    }
    const email = sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || data.user.email,
      subject: `${opts.name} asked for your address`,
      html: addressRequestOwnerHtml({
        name: opts.name,
        email: opts.email,
        registryTitle: opts.listTitle,
        answerUrl: `${siteUrl()}${addressRequestPath(opts.id)}`,
      }),
    });
    await Promise.all([push, email]);
  } catch (err) {
    console.error("[email] Failed to send an address request:", err);
  }
}

/** Sends the owner's address to the guest who asked. False when it couldn't be sent. */
export async function sendAddressToGuest(opts: { request: AddressRequest; address: string }): Promise<boolean> {
  const { list, email } = opts.request;
  try {
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || email,
      subject: `${list.ownerName} sent you their address`,
      html: addressSentGuestHtml({
        ownerName: list.ownerName,
        registryTitle: list.title,
        address: opts.address,
        listUrl: list.isPrivate ? null : `${siteUrl()}/r/${list.slug}`,
      }),
    });
    return true;
  } catch (err) {
    console.error("[email] Failed to send an address to a guest:", err);
    return false;
  }
}

/** What giftThanksHtml says about a gift, for sending it and for the preview beside the form. */
export function giftThanksParts(gift: GiftToThank): Omit<Parameters<typeof giftThanksHtml>[0], "body"> {
  return {
    senderName: gift.senderName,
    giftTitle: gift.giftTitle,
    imageUrl: gift.imageUrl,
    quantity: gift.quantity,
    giftMessage: gift.giftMessage,
    list: gift.list ? { title: gift.list.title, url: `${siteUrl()}/r/${gift.list.slug}` } : null,
    recorded: gift.recorded,
  };
}

/**
 * Thanks someone for a gift, in the manager's name. A reply goes to the
 * manager. False when it couldn't be sent. A giver with the app gets a push
 * next to it.
 */
export async function sendGiftThanksEmail(opts: { gift: GiftToThank; body: string | null; replyTo: string | null }): Promise<boolean> {
  const { gift, body } = opts;
  try {
    await sendEmail({
      from: fromHost(gift.senderName),
      to: TEST_RECIPIENT_OVERRIDE || gift.giverEmail,
      replyTo: hostReplyTo(opts.replyTo),
      subject: thanksSubject(gift.senderName, gift.giftTitle),
      html: giftThanksHtml({ ...giftThanksParts(gift), body }),
    });
    return true;
  } catch (err) {
    console.error("[email] Failed to send thanks for a gift:", err);
    return false;
  }
}

/** Tells a guest or a host about new replies to their comments. False when it couldn't be sent. */
export async function sendCommentRepliesEmail(opts: {
  event: Pick<EventDetails, "id" | "slug" | "title">;
  email: string;
  /** The guest's RSVP token, so the link opens their own invitation. Null for a host, whose link opens the event's Comments tab. */
  guestToken: string | null;
  /** Its row in comment_reply_emails, where its delivery and first open are saved. */
  replyEmailId: string;
  /** Oldest first. */
  replies: { name: string; body: string; comment: string }[];
}): Promise<boolean> {
  try {
    const html = commentRepliesHtml({
      eventTitle: opts.event.title,
      replies: opts.replies,
      commentsUrl: opts.guestToken
        ? `${guestRsvpUrl(opts.event.slug, opts.guestToken)}#comments`
        : `${siteUrl()}/dashboard/events/${opts.event.id}?tab=comments`,
    });
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.email,
      subject: replySubject(opts.replies, opts.event.title),
      html: withOpenPixel(html, replyPixelUrl(siteUrl(), opts.replyEmailId)),
      tags: replyEmailTags(opts.replyEmailId, opts.guestToken ? opts.event.id : null),
    });
    return true;
  } catch (err) {
    console.error("[email] Failed to tell someone about replies:", err);
    return false;
  }
}

/** Tells a list's owner that the gifts hidden from them until after an event are revealed. */
export async function notifyGiftsRevealed(opts: {
  toEmail: string;
  ownerName: string;
  registryId: string;
  registryTitle: string;
  eventTitle: string;
  giftCount: number;
  showsEverything: boolean;
}): Promise<boolean> {
  try {
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.toEmail,
      subject: `🎁 Your gifts from ${opts.eventTitle} are revealed`,
      html: giftsRevealedOwnerHtml({
        ownerName: opts.ownerName,
        registryTitle: opts.registryTitle,
        eventTitle: opts.eventTitle,
        giftCount: opts.giftCount,
        listUrl: `${siteUrl()}/dashboard/registry/${opts.registryId}?tab=purchases`,
        showsEverything: opts.showsEverything,
      }),
    });
    return true;
  } catch (err) {
    console.error("[email] Failed to send the gifts revealed email:", err);
    return false;
  }
}

/**
 * Tells an event's hosts that a guest chose to see the gifts on their own
 * wishlist while the event hides them. Hosts have accounts, and nobody
 * typed their addresses, so it doesn't count against an allowance.
 */
export async function notifyHostsGiftsShown(opts: {
  hostIds: string[];
  ownerName: string;
  registryTitle: string;
  eventTitle: string;
  level: "gifted" | "full";
}): Promise<void> {
  await Promise.all(
    [...new Set(opts.hostIds)].map(async (hostId) => {
      try {
        const [{ data: auth }, { data: profile }] = await Promise.all([
          supabaseAdmin.auth.admin.getUserById(hostId),
          supabaseAdmin.from("profiles").select("full_name").eq("id", hostId).maybeSingle(),
        ]);
        const email = auth.user?.email;
        if (!email || auth.user?.is_anonymous) return;
        const hostName = (profile?.full_name as string | null)?.trim().split(/\s+/)[0] || "there";
        await sendEmail({
          from: FROM,
          to: TEST_RECIPIENT_OVERRIDE || email,
          subject: `${opts.ownerName} chose to see their gifts on ${opts.registryTitle}`,
          html: giftsShownHostHtml({
            hostName,
            ownerName: opts.ownerName,
            registryTitle: opts.registryTitle,
            eventTitle: opts.eventTitle,
            level: opts.level,
          }),
        });
      } catch (err) {
        console.error("[email] Failed to tell a host gifts were shown:", err);
      }
    }),
  );
}

const FOLLOW_REQUEST_EMAIL_GAP_MS = 24 * 60 * 60 * 1000;

// Tells someone a person asked to follow them, by email if they want follow
// request emails and by push on phones with notifications on. At most once
// per follower per day, so withdrawing and asking again can't flood anyone.
export async function notifyFollowRequest(opts: { followerId: string; followeeId: string }) {
  try {
    const [{ data: followee }, { data: follower }, { data: lastEmail }] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("email_follow_requests")
        .eq("id", opts.followeeId)
        .single(),
      supabaseAdmin.from("profiles").select("public_id, full_name").eq("id", opts.followerId).single(),
      supabaseAdmin
        .from("follow_request_emails")
        .select("sent_at")
        .eq("follower_id", opts.followerId)
        .eq("followee_id", opts.followeeId)
        .maybeSingle(),
    ]);

    if (!followee || !follower) return;
    if (lastEmail && Date.now() - new Date(lastEmail.sent_at).getTime() < FOLLOW_REQUEST_EMAIL_GAP_MS) {
      return;
    }

    // Record it before sending, so two requests at once can't both send. The
    // table's name is older than the push: it limits both.
    await supabaseAdmin
      .from("follow_request_emails")
      .upsert(
        { follower_id: opts.followerId, followee_id: opts.followeeId, sent_at: new Date().toISOString() },
        { onConflict: "follower_id,followee_id" },
      );

    const followerName = displayName(follower).slice(0, 60);
    const push = sendPush([opts.followeeId], {
      title: `${followerName} wants to follow you`,
      body: "Approve or decline the request.",
      path: "/account/follows",
    }, "follow_request");

    if (!followee.email_follow_requests) {
      await push;
      return;
    }

    const {
      data: { user },
    } = await supabaseAdmin.auth.admin.getUserById(opts.followeeId);
    if (!user?.email) {
      await push;
      return;
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

    await Promise.all([
      push,
      sendEmail({
        from: FROM,
        to: TEST_RECIPIENT_OVERRIDE || user.email,
        subject: `${followerName} wants to follow you on Regibee`,
        ...unsubscribeHeaders(`${siteUrl}/dashboard/account#profile`),
        html: followRequestHtml({
          followerName,
          profileUrl: `${siteUrl}${profilePath(follower)}`,
          reviewUrl: `${siteUrl}/dashboard/account#follow-requests`,
          settingsUrl: `${siteUrl}/dashboard/account#profile`,
        }),
      }),
    ]);
  } catch (err) {
    console.error("[email] Failed to send follow request email:", err);
  }
}

/**
 * Tells the person who asked to follow that the request was approved. It
 * goes to their own account's address, so it doesn't count against a limit.
 * Off when they turned off follow request emails, since it's the other half
 * of the same exchange.
 */
export async function notifyFollowApproved(opts: { followerId: string; followeeId: string }) {
  try {
    const [{ data: userData }, { data: follower }, { data: followee }] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(opts.followerId),
      supabaseAdmin.from("profiles").select("email_follow_requests").eq("id", opts.followerId).single(),
      supabaseAdmin.from("profiles").select("public_id, full_name").eq("id", opts.followeeId).single(),
    ]);
    const email = userData?.user?.email;
    if (!email || !followee || follower?.email_follow_requests === false) return;
    const name = displayName(followee).slice(0, 60);
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || email,
      subject: `${name} approved your follow request`,
      ...unsubscribeHeaders(`${siteUrl}/dashboard/account#profile`),
      html: followApprovedHtml({ followeeName: name, profileUrl: `${siteUrl}${profilePath(followee)}` }),
    });
  } catch (err) {
    console.error("[email] Failed to send follow approved email:", err);
  }
}

/**
 * The welcome email. Only noteNewAccount (src/lib/new-accounts.ts) sends it,
 * which makes sure each account gets one.
 */
export async function sendWelcomeEmail({ userId, fullName }: { userId: string; fullName: string | null }) {
  try {
    const { data: userData } = await supabaseAdmin.auth.admin.getUserById(userId);
    const email = userData?.user?.email;
    if (!email) return;
    const firstName = fullName?.trim().split(/\s+/)[0] || null;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || email,
      subject: "Welcome to Regibee",
      html: welcomeHtml({ name: firstName, newListUrl: `${siteUrl}/dashboard/new`, eventsUrl: `${siteUrl}/dashboard/events` }),
    });
  } catch (err) {
    console.error("[email] Failed to send welcome email:", err);
  }
}

// An invite to follow someone who may not have an account yet. The caller
// (sendFollowInvite) checks the sending limits and opt-outs first.
export async function sendFollowInviteEmail(opts: {
  toEmail: string;
  inviterName: string;
  /** Their confirmed address. */
  inviterEmail: string | null;
  token: string;
}) {
  try {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const inviterName = opts.inviterName.slice(0, 60);

    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.toEmail,
      subject: followInviteSubject(inviterName),
      html: followInviteHtml({
        inviterName,
        inviterEmail: opts.inviterEmail,
        inviteUrl: `${siteUrl}/follow-invite/${opts.token}`,
      }),
    });
  } catch (err) {
    console.error("[email] Failed to send follow invite:", err);
  }
}

// ── Birthdays ────────────────────────────────────────────────

/**
 * The daily birthday reminder (src/lib/birthdays-server.ts). The caller logs
 * it first, and checks the reader's opt-out. False when it couldn't be sent,
 * so the caller can let a later run try again.
 */
export async function sendBirthdayReminder(opts: {
  toEmail: string;
  toName: string | null;
  days: number;
  birthdays: BirthdayReminderEntry[];
  /** The reader's Gift ideas page. */
  ideasUrl: string;
  settingsUrl: string;
}): Promise<boolean> {
  try {
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.toEmail,
      subject: birthdayReminderSubject(
        opts.birthdays.map((b) => ({ name: b.name.slice(0, 60) })),
        opts.days,
      ),
      ...unsubscribeHeaders(opts.settingsUrl),
      html: birthdayReminderHtml(opts),
    });
    return true;
  } catch (err) {
    console.error("[email] Failed to send a birthday reminder:", err);
    return false;
  }
}

// ── Events ───────────────────────────────────────────────────

function siteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
}

/** A guest's own link to the event page, which lets them RSVP as themselves. */
export function guestRsvpUrl(slug: string, token: string): string {
  return `${siteUrl()}/e/${slug}?g=${encodeURIComponent(token)}`;
}

/**
 * The event as one guest's email may show it. A meal train's address goes
 * only to people who signed up (withAddressFor in signups.ts), and the host
 * can keep the full address from guests who haven't answered
 * (seesFullAddress in event-rsvp-rules.ts).
 */
export function eventForGuest(event: EventDetails, guest: { rsvp_status: string; signedUp?: boolean }): EventDetails {
  return withPrivateDetailsFor(
    withAddressFor(event, Boolean(guest.signedUp)),
    seesFullAddress(event, { isHost: false, guestStatus: guest.rsvp_status }),
  );
}

/**
 * What the event emails say about an event. Pass the event as the reader may
 * see it (eventForGuest).
 */
export function eventEmailDetails(
  event: EventDetails,
  exchange: Pick<GiftExchange, "kind"> | null = null,
  signupTitle: string | null = null,
): EventEmailDetails {
  return {
    title: event.title,
    hostedBy: event.hosted_by,
    date: event.event_date ? formatEventDate(event.event_date) : null,
    time: formatEventTime(event),
    locationName: event.location_name,
    locationAddress: event.location_address,
    mapUrl: mapsUrl(event),
    videoUrl: event.video_url ?? null,
    imageUrl: event.image_url,
    rsvpBy: event.rsvp_by ? formatEventDate(event.rsvp_by) : null,
    exchange: exchange ? { kind: exchange.kind === "everyone" ? "everyone" : "draw" } : null,
    signup: signupTitle
      ? { title: signupTitle, mealTrain: hidesAddressUntilSignup(event.event_type) }
      : null,
  };
}

// Resend takes up to 100 emails in one batch request.
const BATCH_SIZE = 100;

/**
 * The emails that certainly didn't go out after the batch at `start` failed:
 * the batches after it, which weren't tried, and that batch too when Resend
 * refused it for a limit.
 */
function notTaken<T>(sends: T[], start: number, error: unknown): T[] {
  return sends.slice(refusedForLimit(error) ? start : start + BATCH_SIZE);
}

type BounceEvent = Pick<EventDetails, "id" | "retry_bounced_emails">;

/**
 * Whether Regibee still emails this guest address for the event. After it
 * bounced twice in a row, it doesn't, unless the host chose to keep trying
 * (src/lib/email-bounces.ts).
 */
export async function stillEmailed(event: BounceEvent, email: string): Promise<boolean> {
  return (await withoutStopped(event, [email], (e) => e)).length > 0;
}

/** The guest's address, or none when Regibee stopped emailing it. */
async function addressesFor(event: BounceEvent, guest: { email: string }): Promise<string[]> {
  return (await stillEmailed(event, guest.email)) ? [guest.email] : [];
}

/**
 * Emails invitations (or reminders) to guests, in batches. Returns the tokens
 * of the guests whose emails Resend accepted, so the caller marks only those
 * (and the family they were for) as invited, how many emails went, and the
 * ids of the guests whose email certainly didn't (notTaken).
 * Replies go to the host's own address. An email for family members with no
 * address of their own names them in its greeting (reachFamilies in
 * src/lib/households.ts). Guests with the app get a push too.
 */
export async function sendEventInvitations(opts: Parameters<typeof emailInvitations>[0]) {
  const result = await emailInvitations(opts);
  const sent = new Set(result.sentTokens);
  const { event, send, hostName } = opts;
  const kind = send?.kind ?? (opts.reminder ? "reminder" : "invitation");
  pushToGuests(
    event,
    opts.guests.filter((g) => sent.has(g.token)),
    {
      notice:
        send?.kind === "message"
          ? guestMessagePush(event, sendFromName(send.content, hostName), invitationSubject(opts), send.content.message)
          : eventSendPush(event, invitationSubject(opts), send ? sendFromName(send.content, hostName) : hostName),
      kind: SEND_PUSH_KINDS[kind],
    },
  );
  return result;
}

const SEND_PUSH_KINDS: Record<SendKind, PushKind> = {
  invitation: "invitation",
  save_the_date: "save_the_date",
  reminder: "rsvp_reminder",
  message: "event_message",
};

function invitationSubject(opts: Pick<Parameters<typeof emailInvitations>[0], "event" | "send" | "reminder">): string {
  return opts.send
    ? sendSubject(opts.send.kind, opts.send.content, opts.event.title)
    : defaultSendSubject(opts.reminder ? "reminder" : "invitation", opts.event.title);
}

/**
 * One guest's invitation, reminder or message. With `copy`, the version Regibee
 * keeps (src/lib/sent-emails-server.ts): the guest's own links go nowhere, the
 * greeting names `copy.slot`, and the design is the picture at
 * `copy.designUrl`. Both come from here so a copy can't differ in anything else.
 */
export function guestInvitationHtml(
  opts: Parameters<typeof emailInvitations>[0],
  guest: Parameters<typeof emailInvitations>[0]["guests"][number],
  copy?: { slot: string; designUrl: string | null },
): string {
  // Nobody has signed up from an invitation yet, so a meal train's address stays out.
  const shown = eventForGuest(opts.event, guest);
  return eventInvitationHtml({
    guestName: guest.name,
    hostName: opts.hostName,
    event: eventEmailDetails(shown, opts.exchange, opts.signupTitle ?? null),
    message: opts.event.message,
    rsvpUrl: copy ? "#" : guestRsvpUrl(opts.event.slug, guest.token),
    giftsUrl: copy
      ? "#"
      : `${siteUrl()}${sendGiftsPath(opts.event.slug, guest.token, opts.send?.gifts, opts.send?.content.giftsVia ?? "link")}`,
    ...calendarLinks(shown, guest.token, Boolean(copy)),
    reminder: opts.reminder,
    note: opts.reminder ? opts.note : null,
    send: opts.send && {
      ...opts.send,
      greeting: copy ? copy.slot : greetingName(guest.name, guest.people),
      ...(copy && { designUrl: copy.designUrl }),
    },
  });
}

/** The emails of sendEventInvitations. */
async function emailInvitations(opts: {
  event: EventDetails;
  exchange?: GiftExchange | null;
  /** The sign-up sheet's title, when the event has one. */
  signupTitle?: string | null;
  hostName: string;
  /** The addresses a reply goes to. Empty for nobody. */
  replyTo: string[];
  guests: {
    id: string;
    name: string;
    email: string;
    token: string;
    /** Their RSVP, which can decide whether they see the full address. */
    rsvp_status: string;
    /** The account the guest is linked to, for their push. */
    profile_id: string | null | undefined;
    /** Everyone the email is for, when that's more than the guest, for the greeting (greetingName in src/lib/event-sends.ts). */
    people?: { name: string; kid?: boolean }[] | null;
  }[];
  reminder?: boolean;
  /** For a reminder: the host's own note, shown first. */
  note?: string | null;
  /**
   * The send these emails come from (src/lib/event-sends.ts): its id, kind
   * and the host's choices. Its kind and content take the place of
   * `reminder` and `note`.
   */
  send?: Omit<InvitationSend, "greeting"> & { id: string };
}): Promise<{ sentTokens: string[]; emails: number; error: string | null; unsent: string[] }> {
  const subject = invitationSubject(opts);
  const sentTokens = new Set<string>();
  let emails = 0;
  // An address that bounced too often is skipped, and its guest isn't
  // marked as invited or reminded. Callers leave these out first, so their
  // counts are right; this catches anything that slips past.
  const guests = await withoutStopped(opts.event, opts.guests, (g) => g.email);
  // One email per guest, tracked on that guest.
  const sends = guests.map((guest) => ({ guest, to: guest.email }));

  for (let start = 0; start < sends.length; start += BATCH_SIZE) {
    const chunk = sends.slice(start, start + BATCH_SIZE);
    try {
      const { error } = await getMailer().sendBatch(
        chunk.map(({ guest, to }) => ({
          from: fromHost(opts.send ? sendFromName(opts.send.content, opts.hostName) : opts.hostName),
          to: TEST_RECIPIENT_OVERRIDE || to,
          replyTo: hostReplyTo(opts.replyTo),
          subject,
          // The image records when the guest's email app opens it, and the
          // tags tie Resend's delivery events to the guest (src/lib/email-tracking.ts).
          html: withOpenPixel(
            guestInvitationHtml(opts, guest),
            openPixelUrl(siteUrl(), guest.id, opts.send?.id),
          ),
          tags: invitationTags(guest.id, opts.send?.id),
        })),
      );
      if (error) {
        console.error("[email] Failed to send event invitations:", error);
        return {
          sentTokens: [...sentTokens],
          emails,
          error: sendFailedMessage(error, opts.event.time_zone),
          unsent: notTaken(sends, start, error).map((s) => s.guest.id),
        };
      }
      for (const send of chunk) sentTokens.add(send.guest.token);
      emails += chunk.length;
    } catch (err) {
      console.error("[email] Failed to send event invitations:", err);
      return {
        sentTokens: [...sentTokens],
        emails,
        error: sendFailedMessage(err, opts.event.time_zone),
        unsent: notTaken(sends, start, err).map((s) => s.guest.id),
      };
    }
  }

  return { sentTokens: [...sentTokens], emails, error: null, unsent: [] };
}

/**
 * Emails a send as a test, to the host who's writing it or an address they
 * typed. It's the email a guest would get, with "[Test]" before the subject,
 * the event's plain link in place of a guest's, and no tracking. Returns the
 * error to show when it didn't go, or null.
 */
export async function sendTestInvitation(opts: {
  event: EventDetails;
  exchange?: GiftExchange | null;
  signupTitle?: string | null;
  hostName: string;
  /** The host's own address, or one they typed. */
  to: string;
  /** The addresses a reply goes to, as in the real email. Empty for nobody. */
  replyTo: string[];
  send: InvitationSend;
}): Promise<string | null> {
  const { event, send, hostName } = opts;
  const shown = eventForGuest(event, { rsvp_status: "pending" });
  try {
    await sendEmail({
      from: fromHost(sendFromName(send.content, hostName)),
      to: TEST_RECIPIENT_OVERRIDE || opts.to,
      replyTo: hostReplyTo(opts.replyTo),
      subject: `[Test] ${sendSubject(send.kind, send.content, event.title)}`,
      html: eventInvitationHtml({
        guestName: "Guest",
        hostName,
        // As a guest who hasn't answered gets it.
        event: eventEmailDetails(shown, opts.exchange, opts.signupTitle ?? null),
        rsvpUrl: `${siteUrl()}/e/${event.slug}`,
        ...calendarLinks(shown),
        giftsUrl: `${siteUrl()}${sendGiftsPath(event.slug, null, send.gifts, send.content.giftsVia)}`,
        send,
      }),
    });
    return null;
  } catch (err) {
    console.error("[email] Failed to send a test invitation:", err);
    return sendFailedMessage(err, event.time_zone, { what: "The test didn't send." });
  }
}

/**
 * Confirms a guest's RSVP, with their link to change it. When one person
 * answered for their family, each of the others with an address gets their
 * own confirmation too (submitRsvp).
 */
export async function confirmRsvpToGuest(opts: {
  event: EventDetails;
  exchange?: GiftExchange | null;
  /** Whether the guest is in the gift exchange after this RSVP. */
  inExchange?: boolean;
  /** When everyone gives everyone: whether the guest has added a wishlist or gift ideas. */
  hasWishlist?: boolean;
  /** `unnamed` is someone a guest added without a name ("Maria's guest"). */
  guest: { name: string; email: string; token: string; unnamed?: boolean | null };
  /** "waitlist" for a yes that didn't fit under the event's limit. */
  status: "yes" | "no" | "maybe" | "waitlist";
  partySize: number;
  /** The event's sign-up sheet and what this guest signed up for, as "Side (Mac and cheese)". */
  signups?: { title: string; claims: string[] } | null;
  /** The guest's answers to the RSVP questions. */
  answers?: { label: string; value: string }[];
} & Limited) {
  try {
    const addresses = await addressesFor(opts.event, opts.guest);
    if (addresses.length === 0) return;
    const allowed = await allowedCount(opts.allow, addresses.length, opts.guest.email);
    if (allowed < 1) return;
    // A meal train's address goes only to people who signed up for a day.
    const event = withAddressFor(opts.event, (opts.signups?.claims.length ?? 0) > 0);
    const eventUrl = `${siteUrl()}/e/${opts.event.slug}`;
    const subject = hidesAddressUntilSignup(opts.event.event_type)
      ? opts.status === "no"
        ? `Your reply for ${opts.event.title}`
        : `You're signed up: ${opts.event.title}`
      : opts.status === "yes"
        ? `You're going to ${opts.event.title}`
        : opts.status === "waitlist"
          ? `You're on the waitlist for ${opts.event.title}`
          : `Your RSVP for ${opts.event.title}`;
    const ics = opts.status === "no" || opts.status === "waitlist" ? null : eventIcs(event, eventUrl);
    for (const to of addresses.slice(0, allowed)) {
      await sendEmail({
        from: FROM,
        to: TEST_RECIPIENT_OVERRIDE || to,
        subject,
        html: rsvpGuestConfirmationHtml({
          guestName: opts.guest.name,
          status: opts.status,
          partySize: opts.partySize,
          event: eventEmailDetails(event, opts.exchange, opts.signups?.title ?? null),
          rsvpUrl: guestRsvpUrl(opts.event.slug, opts.guest.token),
          calendarUrl: googleCalendarUrl(event, eventUrl),
          icsUrl: calendarFileUrl(opts.event.slug, opts.guest.token),
          inExchange: opts.inExchange,
          hasWishlist: opts.hasWishlist,
          signups: opts.signups?.claims ?? [],
          answers: opts.answers,
          accountOffer: await accountOfferFor(rsvpPromptContext(opts.event.event_type), to, opts.guest.unnamed ? null : opts.guest.name),
        }),
        tags: guestEmailTags(opts.event.id),
        // The event as a calendar file: one tap adds it in Apple Mail and Outlook.
        ...(ics ? { attachments: [{ filename: "invite.ics", content: ics, contentType: "text/calendar; charset=utf-8" }] } : {}),
      });
    }
  } catch (err) {
    console.error("[email] Failed to send RSVP confirmation:", err);
  }
}

/** "Glinda is going to Baby shower", for the host's email and push. */
export function rsvpHeadline(
  event: Pick<EventDetails, "event_type" | "title">,
  guestName: string,
  status: "yes" | "no" | "maybe" | "waitlist",
): string {
  const answer = hidesAddressUntilSignup(event.event_type)
    ? status === "no"
      ? "can't help this time with"
      : status === "waitlist"
        ? "is on the waitlist to help with"
        : "signed up to help with"
    : status === "yes"
      ? "is going to"
      : status === "waitlist"
        ? "is on the waitlist for"
        : status === "maybe"
          ? "might come to"
          : "can't make it to";
  return `${guestName} ${answer} ${event.title}`;
}

/** Tells the event's hosts that a guest replied: its owner, and its co-hosts. */
export async function notifyHostOfRsvp(opts: {
  event: EventDetails;
  /** Who to tell. Leave it out for the owner alone. */
  hostIds?: string[];
  guestName: string;
  status: "yes" | "no" | "maybe" | "waitlist";
  partySize: number;
  note: string | null;
  attending: number;
  pending: number;
  newGuest: boolean;
  /** What the guest signed up for, as "Side (Mac and cheese)". */
  signups?: string[];
  /** The guest's answers to the RSVP questions. */
  answers?: { label: string; value: string }[];
} & Limited) {
  const hostIds = opts.hostIds?.length ? opts.hostIds : [opts.event.owner_id];
  await Promise.all(hostIds.map((hostId) => notifyOneHostOfRsvp(hostId, opts)));
}

async function notifyOneHostOfRsvp(hostId: string, opts: Parameters<typeof notifyHostOfRsvp>[0]) {
  try {
    const [{ data: userData }, { data: profile }] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(hostId),
      supabaseAdmin.from("profiles").select("full_name").eq("id", hostId).single(),
    ]);
    const email = userData?.user?.email;
    // Each host's email counts against the event's visitor email limit.
    if (!email || (await allowedCount(opts.allow, 1)) < 1) return;

    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || email,
      subject: rsvpHeadline(opts.event, opts.guestName, opts.status),
      ...unsubscribeHeaders(`${siteUrl()}/dashboard/events/${opts.event.id}/edit`),
      html: rsvpHostNotificationHtml({
        hostName: profile?.full_name?.trim() || "there",
        guestName: opts.guestName,
        status: opts.status,
        partySize: opts.partySize,
        note: opts.note,
        eventTitle: opts.event.title,
        attending: opts.attending,
        pending: opts.pending,
        manageUrl: `${siteUrl()}/dashboard/events/${opts.event.id}`,
        newGuest: opts.newGuest,
        signups: opts.signups ?? [],
        mealTrain: hidesAddressUntilSignup(opts.event.event_type),
        answers: opts.answers,
      }),
    });
  } catch (err) {
    console.error("[email] Failed to send RSVP notification:", err);
  }
}

/** Tells a waitlisted guest a spot opened and they're going now. */
export async function notifyWaitlistAdmitted(opts: {
  event: EventDetails;
  guest: { name: string; email: string; token: string };
  partySize: number;
} & Limited) {
  try {
    const addresses = await addressesFor(opts.event, opts.guest);
    if (addresses.length === 0) return;
    const allowed = await allowedCount(opts.allow, addresses.length, opts.guest.email);
    if (allowed < 1) return;
    // A meal train's helpers sign up for days, and the address goes with
    // those. A waitlisted helper hasn't got a day yet, so it stays out.
    const event = withAddressFor(opts.event, false);
    const eventUrl = `${siteUrl()}/e/${opts.event.slug}`;
    for (const to of addresses.slice(0, allowed)) {
      await sendEmail({
        from: FROM,
        to: TEST_RECIPIENT_OVERRIDE || to,
        subject: `You're in: ${opts.event.title}`,
        tags: guestEmailTags(opts.event.id),
        html: waitlistAdmittedHtml({
          guestName: opts.guest.name,
          partySize: opts.partySize,
          event: eventEmailDetails(event),
          rsvpUrl: guestRsvpUrl(opts.event.slug, opts.guest.token),
          calendarUrl: googleCalendarUrl(event, eventUrl),
          icsUrl: calendarFileUrl(opts.event.slug, opts.guest.token),
        }),
      });
    }
  } catch (err) {
    console.error("[email] Failed to tell a guest they're off the waitlist:", err);
  }
}

// ── Requests to join ─────────────────────────────────────────

/**
 * The event's calendar file. With a guest's token, it has what only people
 * who are in see, like an address the host hides (src/app/e/[slug]/calendar).
 */
export function calendarFileUrl(slug: string, token?: string | null): string {
  return `${siteUrl()}/e/${slug}/calendar${token ? `?g=${encodeURIComponent(token)}` : ""}`;
}

/**
 * Tells the event's hosts that someone asked to join. It goes whatever the
 * event's "Email hosts when someone RSVPs" says, since a request waits for a
 * host to act. Each host's email counts against the event's visitor limit.
 */
export async function notifyHostsOfJoinRequest(opts: {
  event: EventDetails;
  hostIds: string[];
  guestName: string;
  answer: "yes" | "maybe";
  partySize: number;
  note: string | null;
  /** Requests waiting, counting this one. */
  waiting: number;
  answers?: { label: string; value: string }[];
} & Limited) {
  await Promise.all(
    opts.hostIds.map(async (hostId) => {
      try {
        const [{ data: userData }, { data: profile }] = await Promise.all([
          supabaseAdmin.auth.admin.getUserById(hostId),
          supabaseAdmin.from("profiles").select("full_name").eq("id", hostId).single(),
        ]);
        const email = userData?.user?.email;
        if (!email || (await allowedCount(opts.allow, 1)) < 1) return;
        await sendEmail({
          from: FROM,
          to: TEST_RECIPIENT_OVERRIDE || email,
          subject: joinRequestHeadline(opts.event, opts.guestName),
          html: joinRequestHostHtml({
            hostName: profile?.full_name?.trim() || "there",
            guestName: opts.guestName,
            answer: opts.answer,
            partySize: opts.partySize,
            note: opts.note,
            eventTitle: opts.event.title,
            waiting: opts.waiting,
            manageUrl: `${siteUrl()}/dashboard/events/${opts.event.id}`,
            answers: opts.answers,
            mealTrain: hidesAddressUntilSignup(opts.event.event_type),
          }),
        });
      } catch (err) {
        console.error("[email] Failed to tell a host about a request to join:", err);
      }
    }),
  );
}

/**
 * Tells the event's hosts that a guest asked to change their email. It counts
 * against the event's visitor limit, like a request to join.
 */
export async function notifyHostsOfEmailChange(opts: {
  event: EventDetails;
  hostIds: string[];
  guestName: string;
  oldEmail: string | null;
  newEmail: string;
} & Limited) {
  await Promise.all(
    opts.hostIds.map(async (hostId) => {
      try {
        const [{ data: userData }, { data: profile }] = await Promise.all([
          supabaseAdmin.auth.admin.getUserById(hostId),
          supabaseAdmin.from("profiles").select("full_name").eq("id", hostId).single(),
        ]);
        const email = userData?.user?.email;
        if (!email || (await allowedCount(opts.allow, 1)) < 1) return;
        await sendEmail({
          from: FROM,
          to: TEST_RECIPIENT_OVERRIDE || email,
          subject: emailChangeHeadline(opts.guestName),
          html: emailChangeHostHtml({
            hostName: profile?.full_name?.trim() || "there",
            guestName: opts.guestName,
            oldEmail: opts.oldEmail,
            newEmail: opts.newEmail,
            eventTitle: opts.event.title,
            manageUrl: `${siteUrl()}/dashboard/events/${opts.event.id}?tab=guests`,
          }),
        });
      } catch (err) {
        console.error("[email] Failed to tell a host about an email change:", err);
      }
    }),
  );
}

/** "Maria asked to change their email", for the hosts' email and push. */
export function emailChangeHeadline(guestName: string): string {
  return `${guestName} asked to change their email`;
}

/** "Glinda asked to join Baby shower", for the hosts' email and push. */
export function joinRequestHeadline(event: Pick<EventDetails, "event_type" | "title">, guestName: string): string {
  return hidesAddressUntilSignup(event.event_type)
    ? `${guestName} asked to help with ${event.title}`
    : `${guestName} asked to join ${event.title}`;
}

/** Tells someone who asked to join that a host approved them, with their own link. */
export async function notifyJoinApproved(opts: {
  event: EventDetails;
  guest: { name: string; email: string; token: string };
  status: "yes" | "maybe" | "waitlist";
  partySize: number;
} & Limited) {
  try {
    if (!(await stillEmailed(opts.event, opts.guest.email))) return;
    if ((await allowedCount(opts.allow, 1, opts.guest.email)) < 1) return;
    // A meal train's helpers haven't picked a day yet, so its address stays out.
    const event = withAddressFor(opts.event, false);
    const eventUrl = `${siteUrl()}/e/${opts.event.slug}`;
    const ics = opts.status === "waitlist" ? null : eventIcs(event, eventUrl);
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.guest.email,
      subject:
        opts.status === "waitlist" ? `You're on the waitlist for ${opts.event.title}` : `You're in: ${opts.event.title}`,
      tags: guestEmailTags(opts.event.id),
      html: joinRequestApprovedHtml({
        guestName: opts.guest.name,
        status: opts.status,
        partySize: opts.partySize,
        event: eventEmailDetails(event),
        rsvpUrl: guestRsvpUrl(opts.event.slug, opts.guest.token),
        calendarUrl: googleCalendarUrl(event, eventUrl),
        icsUrl: calendarFileUrl(opts.event.slug, opts.guest.token),
      }),
      ...(ics ? { attachments: [{ filename: "invite.ics", content: ics, contentType: "text/calendar; charset=utf-8" }] } : {}),
    });
  } catch (err) {
    console.error("[email] Failed to tell someone their request was approved:", err);
  }
}

/** Tells someone who asked to join that a host declined. Says nothing about the event's details. */
export async function notifyJoinDeclined(opts: {
  event: Pick<EventDetails, "id" | "title" | "retry_bounced_emails">;
  guest: { name: string; email: string };
} & Limited) {
  try {
    if (!(await stillEmailed(opts.event, opts.guest.email))) return;
    if ((await allowedCount(opts.allow, 1, opts.guest.email)) < 1) return;
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.guest.email,
      subject: `Your request to join ${opts.event.title}`,
      tags: guestEmailTags(opts.event.id),
      html: joinRequestDeclinedHtml({ guestName: opts.guest.name, eventTitle: opts.event.title }),
    });
  } catch (err) {
    console.error("[email] Failed to tell someone their request was declined:", err);
  }
}

// ── Updates to guests (#100) ─────────────────────────────────

/** One guest's email, and the account their row is linked to, for their push. */
type GuestEmail = { to: string; subject: string; html: string; profile_id?: string | null };

/**
 * Sends one email per guest, in batches, from the host's name. Returns how
 * many guests Resend accepted an email for, how many emails that was (for
 * settleEmails), an error to show when a batch failed, and the addresses
 * whose email certainly didn't go (notTaken). Addresses that bounced too often are left out
 * (src/lib/email-bounces.ts), so `to` says which ones it emailed. With a
 * `push`, the guests it emailed who have the app get that too.
 */
async function sendGuestEmails(
  allEmails: GuestEmail[],
  opts: Parameters<typeof emailGuests>[1] & { event: EventDetails; push: GuestPush | null },
): Promise<{ sent: number; to: string[]; emails: number; error: string | null; unsent: string[] }> {
  const { reached, ...result } = await emailGuests(allEmails, opts);
  if (opts.push) pushToGuests(opts.event, reached, opts.push);
  return { sent: reached.length, to: reached.map((guest) => guest.email), ...result };
}

/** The emails of sendGuestEmails. `reached` is who Resend accepted one for. */
async function emailGuests(
  allEmails: GuestEmail[],
  opts: { hostName: string; replyTo: string | null; event: BounceEvent & Pick<EventDetails, "time_zone"> },
): Promise<{ reached: PushGuest[]; emails: number; error: string | null; unsent: string[] }> {
  const live = await withoutStopped(opts.event, allEmails, (e) => e.to);
  const sends = live.map((email) => ({ to: email.to, email }));
  const reached: PushGuest[] = [];
  let emails = 0;
  for (let start = 0; start < sends.length; start += BATCH_SIZE) {
    const chunk = sends.slice(start, start + BATCH_SIZE);
    try {
      const { error } = await getMailer().sendBatch(
        chunk.map(({ to, email }) => ({
          from: fromHost(opts.hostName),
          to: TEST_RECIPIENT_OVERRIDE || to,
          replyTo: hostReplyTo(opts.replyTo),
          subject: email.subject,
          html: email.html,
          tags: guestEmailTags(opts.event.id),
        })),
      );
      if (error) {
        console.error("[email] Failed to send to guests:", error);
        return {
          reached,
          emails,
          error: sendFailedMessage(error, opts.event.time_zone),
          unsent: notTaken(sends, start, error).map((s) => s.to),
        };
      }
      reached.push(...chunk.map(({ to, email }) => ({ email: to, profile_id: email.profile_id })));
      emails += chunk.length;
    } catch (err) {
      console.error("[email] Failed to send to guests:", err);
      return {
        reached,
        emails,
        error: sendFailedMessage(err, opts.event.time_zone),
        unsent: notTaken(sends, start, err).map((s) => s.to),
      };
    }
  }
  return { reached, emails, error: null, unsent: [] };
}

/**
 * A host's message as one guest gets it, or without a guest, the copy Regibee
 * keeps, whose link goes nowhere. It says the same to everyone.
 */
export function oneMessageHtml(
  message: { event: Pick<EventDetails, "title" | "slug">; hostName: string; body: string },
  guest: { name: string; token: string } | null,
): string {
  return guestMessageHtml({
    guestName: guest?.name ?? "Guest",
    hostName: message.hostName,
    eventTitle: message.event.title,
    body: message.body,
    rsvpUrl: guest ? guestRsvpUrl(message.event.slug, guest.token) : "#",
  });
}

/** A message the host wrote, to the guests they chose. */
export async function sendGuestMessage(opts: {
  event: EventDetails;
  hostName: string;
  replyTo: string | null;
  subject: string;
  body: string;
  guests: ({ name: string; token: string } & PushGuest)[];
}): Promise<{ sent: number; to: string[]; emails: number; error: string | null }> {
  return sendGuestEmails(
    opts.guests.map((guest) => ({
      to: guest.email,
      profile_id: guest.profile_id,
      subject: opts.subject,
      html: oneMessageHtml(opts, guest),
    })),
    { ...opts, push: { notice: guestMessagePush(opts.event, opts.hostName, opts.subject, opts.body), kind: "event_message" } },
  );
}

const PART_LABELS: Record<ChangedPart, string> = { date: "Date", time: "Time", place: "Place" };

function describePart(event: EventDetails, part: ChangedPart): string {
  if (part === "date") return event.event_date ? formatEventDate(event.event_date) : "No date";
  if (part === "time") return formatEventTime(event) ?? "No time";
  return eventLocationText(event) || "No place";
}

/** A link as the email has it, or in the copy Regibee keeps, one that goes nowhere. None stays none. */
function emailedLink(url: string | null, copy: boolean): string | null {
  return url && copy ? "#" : url;
}

/**
 * An email's calendar buttons, or none for an event with no date. `shown` is
 * the event as its guest may see it (eventForGuest), so a hidden address stays
 * out of the calendar too. `copy` is for the email Regibee keeps.
 */
export function calendarLinks(shown: EventDetails, token?: string | null, copy = false): { calendarUrl: string | null; icsUrl: string | null } {
  if (!shown.event_date) return { calendarUrl: null, icsUrl: null };
  return {
    calendarUrl: emailedLink(googleCalendarUrl(shown, `${siteUrl()}/e/${shown.slug}`), copy),
    icsUrl: emailedLink(calendarFileUrl(shown.slug, token), copy),
  };
}

/** What a change to the date, time or place tells guests. */
interface EventChange {
  before: EventDetails;
  after: EventDetails;
  parts: ChangedPart[];
  hostName: string;
}

/**
 * One guest's email about a change, for sending and for the host's preview.
 * A meal train's address goes only to guests who signed up for a day
 * (withAddressFor in signups.ts), so a place change on a meal train reaches
 * only them: null when nothing this guest can see changed. A guest who
 * can't see the full address yet hears that it changed, not what it is.
 * `copy` makes the one Regibee keeps, whose links go nowhere.
 */
export function eventChangeEmail(
  change: EventChange,
  guest: { name: string; token: string; rsvp_status: string; signedUp: boolean },
  copy = false,
): { subject: string; html: string } | null {
  const what = change.parts.map((p) => PART_LABELS[p].toLowerCase());
  const subject = `New ${what.length === 1 ? what[0] : `${what.slice(0, -1).join(", ")} and ${what[what.length - 1]}`}: ${change.after.title}`;
  const before = eventForGuest(change.before, guest);
  const after = eventForGuest(change.after, guest);
  const seesAddress = seesFullAddress(change.after, { isHost: false, guestStatus: guest.rsvp_status });
  const addressWaits = privateDetailsHidden({ ...change.after, video_url: null }, seesAddress);
  // Only the parts this guest can see: a meal train's place is for helpers.
  const parts = change.parts.filter(
    (part) => part !== "place" || guest.signedUp || !hidesAddressUntilSignup(change.after.event_type),
  );
  if (parts.length === 0) return null;
  const newTime = parts.includes("date") || parts.includes("time");
  return {
    subject,
    html: eventChangedHtml({
      guestName: guest.name,
      hostName: change.hostName,
      event: eventEmailDetails(after),
      changes: parts.map((part) => ({
        label: PART_LABELS[part],
        before: describePart(before, part),
        after:
          part === "place" && addressWaits
            ? [eventLocationText(after), "The full address shows on your invitation once you RSVP."].filter(Boolean).join(". ")
            : describePart(after, part),
      })),
      rsvpUrl: copy ? "#" : guestRsvpUrl(change.after.slug, guest.token),
      calendarUrl: emailedLink(newTime ? googleCalendarUrl(after, `${siteUrl()}/e/${change.after.slug}`) : null, copy),
      icsUrl: emailedLink(newTime ? calendarFileUrl(change.after.slug, guest.token) : null, copy),
    }),
  };
}

/** Tells guests the date, time or place changed (eventChangeEmail). */
export async function sendEventChangeEmails(
  opts: EventChange & {
    replyTo: string | null;
    guests: ({ name: string; token: string; rsvp_status: string; signedUp: boolean } & PushGuest)[];
  },
): Promise<{ sent: number; to: string[]; emails: number; error: string | null }> {
  const emails = opts.guests.flatMap((guest) => {
    const email = eventChangeEmail(opts, guest);
    return email ? [{ to: guest.email, profile_id: guest.profile_id, ...email }] : [];
  });
  // Everyone's subject is the same. The new place stays out of the push.
  const newTime = opts.parts.includes("date") || opts.parts.includes("time");
  const date = opts.after.event_date && formatEventDate(opts.after.event_date);
  const when = [date, formatEventTime(opts.after)].filter(Boolean).join(" · ");
  const push: GuestPush | null = emails[0]
    ? { notice: eventChangePush(opts.after, emails[0].subject, newTime ? when : null), kind: "event_change" }
    : null;
  return sendGuestEmails(emails, { ...opts, event: opts.after, push });
}

/**
 * Tells guests the host cancelled the event. Returns how many were sent.
 * `pageStaysUp` when the host cancelled it rather than deleting it: each
 * email links to the guest's invitation, which says it's cancelled.
 */
export async function sendEventCancelledEmails(opts: {
  event: EventDetails;
  hostName: string;
  replyTo: string | null;
  guests: ({ name: string; token?: string } & PushGuest)[];
  pageStaysUp?: boolean;
}): Promise<{ sent: number; emails: number; error: string | null }> {
  return sendGuestEmails(
    opts.guests.map((guest) => ({
      to: guest.email,
      profile_id: guest.profile_id,
      subject: eventCancelledSubject(opts.event.title),
      html: eventCancelledHtml({
        guestName: guest.name,
        hostName: opts.hostName,
        eventTitle: opts.event.title,
        date: opts.event.event_date ? formatEventDate(opts.event.event_date) : null,
        note: opts.event.cancel_note ?? null,
        invitationUrl: opts.pageStaysUp && guest.token ? guestRsvpUrl(opts.event.slug, guest.token) : null,
      }),
    })),
    {
      ...opts,
      push: {
        notice: eventCancelledPush(
          opts.event,
          eventCancelledSubject(opts.event.title),
          opts.event.cancel_note ?? null,
          Boolean(opts.pageStaysUp),
        ),
        kind: "event_cancelled",
      },
    },
  );
}

/**
 * Tells guests a host took them off the sign-up sheet. `emails` comes from
 * signupRemovalEmails. `sheetGone` when the host removed the whole sheet, so
 * there's nothing else to pick.
 */
export async function sendSignupRemovedEmails(opts: {
  event: EventDetails;
  hostName: string;
  replyTo: string | null;
  emails: ({ token: string; who: string[] | null; claims: string[] } & PushGuest)[];
  sheetGone: boolean;
}): Promise<{ sent: number; emails: number; error: string | null }> {
  const subject = `Change to your sign-up: ${opts.event.title}`;
  return sendGuestEmails(
    opts.emails.map((guest) => ({
      to: guest.email,
      profile_id: guest.profile_id,
      subject,
      html: signupRemovedHtml({
        hostName: opts.hostName,
        eventTitle: opts.event.title,
        who: guest.who,
        claims: guest.claims,
        sheetGone: opts.sheetGone,
        rsvpUrl: guestRsvpUrl(opts.event.slug, guest.token),
      }),
    })),
    {
      ...opts,
      push: { notice: signupRemovedPush(opts.event, subject, opts.hostName, opts.sheetGone), kind: "signup_removed" },
    },
  );
}

/**
 * The day-before reminder as one guest gets it, for the send and the app's
 * preview. `copy` makes the one Regibee keeps, whose links go nowhere and
 * whose design is the picture at `copy.designUrl`.
 */
export function dayBeforeReminderEmail(
  event: EventDetails,
  days: number,
  hostName: string,
  guest: { token: string; signups: string[]; reply: DayBeforeReply },
  copy: { designUrl: string | null } | null = null,
): { subject: string; html: string } {
  const shown = eventForGuest(event, { rsvp_status: guest.reply.status, signedUp: guest.signups.length > 0 });
  const subject = dayBeforeSubject(event.title, days);
  return {
    subject,
    html: dayBeforeReminderHtml({
      subject,
      hostName,
      event: eventEmailDetails(shown),
      reply: guest.reply,
      closed: rsvpClosedReason(event, addDays(event.event_date ?? "2000-01-01", -days), false) === "deadline",
      designUrl: copy ? copy.designUrl : designCardUrl(event),
      colors: eventEmailColors(event),
      rsvpUrl: copy ? "#" : guestRsvpUrl(event.slug, guest.token),
      ...calendarLinks(shown, guest.token, Boolean(copy)),
      signups: guest.signups,
      note: event.day_before_note,
    }),
  };
}

/**
 * The day before the event, to the guests due one. Returns how many were sent, to
 * which addresses, and the ones whose email certainly didn't go (notTaken).
 */
export async function sendDayBeforeReminders(opts: {
  event: EventDetails;
  /** How many days away the event is. */
  days: number;
  hostName: string;
  /** Where guests' replies go: the host's own address. */
  replyTo: string | null;
  guests: ({ name: string; token: string; signups: string[]; reply: DayBeforeReply } & PushGuest)[];
}): Promise<{ sent: number; to: string[]; unsent: string[] }> {
  const { sent, to, unsent } = await sendGuestEmails(
    opts.guests.map((guest) => ({
      to: guest.email,
      profile_id: guest.profile_id,
      ...dayBeforeReminderEmail(opts.event, opts.days, opts.hostName, guest),
    })),
    { ...opts, push: { notice: dayBeforePush(opts.event, formatEventTime(opts.event), opts.days), kind: "day_before" } },
  );
  return { sent, to, unsent };
}
