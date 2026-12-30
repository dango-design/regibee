/**
 * Pure HTML template functions for all Regibee emails.
 * Used by email.ts for sending and by Storybook for visual preview.
 *
 * Every template returns its HTML through emailLayout (src/lib/email-font.ts),
 * which sets the font and draws the wordmark, the card and the fine print. A
 * new template must too, or mail apps with no font of their own show it in
 * Times.
 *
 * Emails name a list by its title, never "your registry": the same email goes
 * to a baby registry, a birthday wishlist and a Christmas list.
 */

import { answerLabel } from "@/lib/rsvp-questions";
import { formatPrice } from "@/lib/money";
import { savedIdeasText, type SavedIdeas } from "@/lib/gift-ideas";
import { formatBirthdayDate } from "@/lib/gift-profile";
import { giftSightText, type GiftSight } from "@/lib/gift-sight";
import { holdLength } from "@/lib/gifts";
import { paymentNote, paypalPayUrl, venmoPayUrl } from "@/lib/payment-links";
import { midSentence } from "@/lib/registry-copy";
import {
  NO_SEND_WORDS,
  defaultSendButton,
  defaultSendWords,
  hostsOnCard,
  greetingLine,
  replyByLine,
  sendFromName,
  showsSendLine,
  type EventEmailDetails,
  type SendContent,
  type SendGifts,
  type SendKind,
} from "@/lib/event-sends";
import type { DayBeforeReply } from "@/lib/message-timeline";
import {
  EMAIL_BOX_STYLE,
  EMAIL_COLORS,
  EMAIL_FONT_FAMILY,
  EMAIL_MUTED,
  EMAIL_SMALL_STYLE,
  EMAIL_TEXT,
  emailBoxStyle,
  emailButton,
  emailCopyLink,
  emailItemCard,
  emailLayout,
  emailLink,
  emailLinks,
  emailQuote,
  emailSmallButton,
  escapeHtml,
  multiline,
  type EmailColors,
} from "./email-font.ts";

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

/** "2 of them · $89.99 each · Amazon", leaving out what isn't known. */
function itemDetails(opts: { quantity?: number; price?: number | null; storeName?: string | null }): string {
  const parts: string[] = [];
  const many = (opts.quantity ?? 1) > 1;
  if (many) parts.push(`${opts.quantity} of them`);
  if (opts.price) parts.push(`${formatPrice(opts.price)}${many ? " each" : ""}`);
  if (opts.storeName) parts.push(opts.storeName);
  return parts.join(" · ");
}

/** The owners' handles, with a link that opens Venmo or PayPal with the amount filled in where one can be built. */
function formatPaymentBlock(
  paymentMethods: { venmo?: string; paypal?: string; zelle?: string } | undefined,
  gift: { amount: number; title: string },
): string {
  if (!paymentMethods || (!paymentMethods.venmo && !paymentMethods.paypal && !paymentMethods.zelle)) {
    return "";
  }
  const venmoUrl = venmoPayUrl({ handle: paymentMethods.venmo, amount: gift.amount, note: paymentNote(gift.title) });
  const paypalUrl = paypalPayUrl({ handle: paymentMethods.paypal, amount: gift.amount });
  const payLink = (url: string | null) => (url ? ` &nbsp;·&nbsp; ${emailLink(url, `Pay ${formatPrice(gift.amount)}`)}` : "");
  const lines = [];
  if (paymentMethods.venmo) lines.push(`<strong>Venmo:</strong> ${escapeHtml(paymentMethods.venmo)}${payLink(venmoUrl)}`);
  if (paymentMethods.paypal) lines.push(`<strong>PayPal:</strong> ${escapeHtml(paymentMethods.paypal)}${payLink(paypalUrl)}`);
  if (paymentMethods.zelle) lines.push(`<strong>Zelle:</strong> ${escapeHtml(paymentMethods.zelle)}`);
  return `<p style="${EMAIL_BOX_STYLE}">If you haven't sent it yet:<br/>${lines.join("<br/>")}</p>`;
}

function registryStoreLine(parentName: string, storeName?: string): string {
  return storeName
    ? `<p>It's on ${escapeHtml(midSentence(parentName))}'s ${escapeHtml(storeName)} registry, so buy it there and it counts toward the registry. ${escapeHtml(storeName)} has their address.</p>`
    : "";
}

function addressBlock(shippingAddress?: string): string {
  return shippingAddress
    ? `<p style="${EMAIL_BOX_STYLE}"><strong>Ship to:</strong><br/>${multiline(shippingAddress)}</p>`
    : "";
}

/** The offer of an account in a guest's confirmation email (src/lib/account-prompt.ts). Null leaves it out. */
export interface EmailAccountOffer {
  /** "Planning something too?", before the link. Left out when the line starts with the link. */
  before?: string;
  /** "to make your own invitation.", after the link. */
  after: string;
  signupUrl: string;
}

function accountOfferLine(offer: EmailAccountOffer | null | undefined): string {
  if (!offer) return "";
  return `<p>${offer.before ? `${escapeHtml(offer.before)} ` : ""}${emailLink(offer.signupUrl, "Sign up free")} ${escapeHtml(offer.after)}</p>`;
}

// ── Buyer Confirmations ──────────────────────────────────────

/** Sent when a guest reserves an item. The item is held for them while they buy it. */
export function itemReservedBuyerHtml(opts: {
  buyerName: string;
  itemTitle: string;
  quantity: number;
  parentName: string;
  registryTitle: string;
  /** How long the reservation holds the item, in hours. */
  holdHours: number;
  shippingAddress?: string;
  /** Set when the item is on the owners' own store registry, which has their address. */
  registryStoreName?: string;
  shopUrl?: string;
  storeName?: string;
  itemImageUrl?: string | null;
  itemPrice?: number | null;
  confirmUrl: string;
  releaseUrl: string;
}): string {
  const buyLabel = opts.storeName ? `Shop at ${opts.storeName}` : "Shop now";

  return emailLayout({
    preheader: "Once you've bought it, let us know.",
    eyebrow: opts.registryTitle,
    heading: `Reserved for you for ${holdLength(opts.holdHours)}`,
    body: `
      ${emailItemCard({
        title: opts.itemTitle,
        imageUrl: opts.itemImageUrl,
        details: itemDetails({ quantity: opts.quantity, price: opts.itemPrice, storeName: opts.storeName }),
      })}
      <p>Nobody else can reserve it while you buy it.</p>
      ${registryStoreLine(opts.parentName, opts.registryStoreName)}
      ${addressBlock(opts.shippingAddress)}
      ${opts.shopUrl ? emailButton(opts.shopUrl, buyLabel) : ""}
      <p>Once you've bought it, let us know, so nobody else buys it too.</p>
      ${emailLinks([
        { href: opts.confirmUrl, label: "I bought it" },
        { href: opts.releaseUrl, label: "Cancel reservation" },
      ])}
      <p style="${EMAIL_SMALL_STYLE}">If you don't confirm within ${holdLength(opts.holdHours)}, it goes back on the list for other guests.</p>`,
    footer: `You're getting this because you reserved a gift on ${escapeHtml(opts.registryTitle)}.`,
  });
}

/** Sent once, shortly before a guest's reservation runs out: a third of the way from the end, a day at most. */
export function itemReservationReminderBuyerHtml(opts: {
  buyerName: string;
  itemTitle: string;
  parentName: string;
  registryTitle: string;
  /** Hours left, rounded. */
  hoursLeft: number;
  shippingAddress?: string;
  registryStoreName?: string;
  shopUrl?: string;
  storeName?: string;
  itemImageUrl?: string | null;
  itemPrice?: number | null;
  confirmUrl: string;
  releaseUrl: string;
}): string {
  const buyLabel = opts.storeName ? `Shop at ${opts.storeName}` : "Shop now";
  const hours = opts.hoursLeft === 1 ? "about an hour" : `about ${opts.hoursLeft} hours`;

  return emailLayout({
    preheader: "Already bought it? Let us know, so nobody else buys it too.",
    eyebrow: opts.registryTitle,
    heading: `Your reservation ends in ${hours}`,
    body: `
      ${emailItemCard({
        title: opts.itemTitle,
        imageUrl: opts.itemImageUrl,
        details: itemDetails({ price: opts.itemPrice, storeName: opts.storeName }),
      })}
      <p>After that, it goes back on the list for other guests.</p>
      ${registryStoreLine(opts.parentName, opts.registryStoreName)}
      ${addressBlock(opts.shippingAddress)}
      ${opts.shopUrl ? emailButton(opts.shopUrl, buyLabel) : ""}
      <p>Already bought it? Let us know, so nobody else buys it too.</p>
      ${emailLinks([
        { href: opts.confirmUrl, label: "I bought it" },
        { href: opts.releaseUrl, label: "Cancel reservation" },
      ])}`,
    footer: `You're getting this because you reserved a gift on ${escapeHtml(opts.registryTitle)}.`,
  });
}

/** Sent when a reservation ran out and the item went back on the list. */
export function itemReservationEndedBuyerHtml(opts: {
  buyerName: string;
  itemTitle: string;
  registryTitle: string;
  registryUrl?: string;
}): string {
  return emailLayout({
    preheader: "It's back on the list for other guests.",
    eyebrow: opts.registryTitle,
    heading: "Your reservation ended",
    body: `
      <p>Your reservation on <strong>${escapeHtml(opts.itemTitle)}</strong> ended, so it's back on the list for other guests.</p>
      <p>If you bought it anyway, or still want to, reserve it again. If someone else has, you could pick another gift.</p>
      ${opts.registryUrl ? emailButton(opts.registryUrl, "See the list") : ""}`,
    footer: `You're getting this because you reserved a gift on ${escapeHtml(opts.registryTitle)}.`,
  });
}

/**
 * Sent when a list's manager cancels a guest's reservation before the guest
 * bought it. Deleting the item sends giftRemovedBuyerHtml instead.
 */
export function itemReservationCancelledBuyerHtml(opts: {
  buyerName: string;
  itemTitle: string;
  parentName: string;
  registryTitle: string;
  registryUrl?: string;
}): string {
  return emailLayout({
    preheader: "You don't need to buy it.",
    eyebrow: opts.registryTitle,
    heading: "Your reservation was cancelled",
    body: `
      <p>${escapeHtml(opts.parentName)} cancelled your reservation of <strong>${escapeHtml(opts.itemTitle)}</strong>, so you don't need to buy it.</p>
      <p>If you already bought it, tell ${escapeHtml(midSentence(opts.parentName))} it's from you, or pick something else from the list.</p>
      ${opts.registryUrl ? emailButton(opts.registryUrl, "See the list") : ""}`,
    footer: `You're getting this because you reserved a gift on ${escapeHtml(opts.registryTitle)}.`,
  });
}

/** Sent when a guest says they bought the item. */
export function itemGivenBuyerHtml(opts: {
  buyerName: string;
  itemTitle: string;
  quantity: number;
  parentName: string;
  /** What the owner sees of the gift. Null leaves the line out. */
  sight: GiftSight | null;
  registryTitle: string;
  itemImageUrl?: string | null;
  registryUrl?: string;
  undoUrl?: string;
  accountOffer?: EmailAccountOffer | null;
}): string {
  const sight = opts.sight && giftSightText(opts.parentName, opts.sight);

  return emailLayout({
    preheader: sight ?? `From ${opts.registryTitle}.`,
    eyebrow: opts.registryTitle,
    heading: "Thanks for your gift!",
    body: `
      ${emailItemCard({ title: opts.itemTitle, imageUrl: opts.itemImageUrl, details: itemDetails({ quantity: opts.quantity }) })}
      ${sight ? `<p>${escapeHtml(sight)}</p>` : ""}
      ${opts.registryUrl ? emailButton(opts.registryUrl, "See the list") : ""}
      ${emailLinks([{ href: opts.undoUrl, label: "Undo this gift" }])}
      ${accountOfferLine(opts.accountOffer)}`,
    footer: `You're getting this because you gave a gift on ${escapeHtml(opts.registryTitle)}.`,
  });
}

/**
 * Sent when a guest says they sent the owners the money for an item the owners
 * bought themselves. The gift is saved as given at once, so the guest gets a
 * way to undo it.
 */
export function itemCoveredBuyerHtml(opts: {
  buyerName: string;
  itemTitle: string;
  quantity: number;
  /** Price times quantity. Null when the item has no price. */
  amount: number | null;
  parentName: string;
  /** What the owner sees of the gift. Null leaves the line out. */
  sight: GiftSight | null;
  registryTitle: string;
  itemImageUrl?: string | null;
  registryUrl?: string;
  undoUrl?: string;
  accountOffer?: EmailAccountOffer | null;
}): string {
  const sight = opts.sight && giftSightText(opts.parentName, opts.sight, { paid: true });

  return emailLayout({
    preheader: sight ?? `From ${opts.registryTitle}.`,
    eyebrow: opts.registryTitle,
    heading: `Thanks for gifting the ${opts.itemTitle}!`,
    body: `
      ${emailItemCard({ title: opts.itemTitle, imageUrl: opts.itemImageUrl, details: itemDetails({ quantity: opts.quantity }) })}
      <p>You covered the cost of the ${escapeHtml(opts.itemTitle)}, which makes this your gift.${sight ? ` ${escapeHtml(sight)}` : ""}</p>
      ${opts.registryUrl ? emailButton(opts.registryUrl, "See the list") : ""}
      ${emailLinks([{ href: opts.undoUrl, label: "Undo this gift" }])}
      <p style="${EMAIL_SMALL_STYLE}">Didn't send it after all? Undo the gift, and it goes back on the list.</p>
      ${accountOfferLine(opts.accountOffer)}`,
    footer: `You're getting this because you gave a gift on ${escapeHtml(opts.registryTitle)}.`,
  });
}

/** Sent when a guest gives to a gift fund. */
export function cashFundContributionBuyerHtml(opts: {
  buyerName: string;
  fundTitle: string;
  amount: number;
  parentName: string;
  /** What the owner sees of the gift. Null leaves the line out. */
  sight: GiftSight | null;
  registryTitle: string;
  paymentMethods?: { venmo?: string; paypal?: string; zelle?: string };
  registryUrl?: string;
  accountOffer?: EmailAccountOffer | null;
}): string {
  const sight = opts.sight && giftSightText(opts.parentName, opts.sight, { paid: true });

  return emailLayout({
    preheader: sight ?? `From ${opts.registryTitle}.`,
    eyebrow: opts.registryTitle,
    heading: `Thanks for giving ${formatPrice(opts.amount)}!`,
    body: `
      <p>Your gift goes to <strong>${escapeHtml(opts.fundTitle)}</strong>.${sight ? ` ${escapeHtml(sight)}` : ""}</p>
      ${formatPaymentBlock(opts.paymentMethods, { amount: opts.amount, title: opts.fundTitle })}
      ${opts.registryUrl ? emailButton(opts.registryUrl, "See the list") : ""}
      ${accountOfferLine(opts.accountOffer)}`,
    footer: `You're getting this because you gave to a gift fund on ${escapeHtml(opts.registryTitle)}. Regibee doesn't handle the money.`,
  });
}

// ── Owner Notifications ──────────────────────────────────────

function managerFooter(registryTitle: string, settingsUrl?: string | null): string {
  const choose = settingsUrl ? ` ${emailLink(settingsUrl, "Get one email a day, or none")}` : "";
  return `You're getting this because you manage ${escapeHtml(registryTitle)} on Regibee.${choose}`;
}

/** Sent to the owners and managers when a guest says they bought an item. */
export function itemGivenOwnerHtml(opts: {
  ownerName: string;
  registryTitle: string;
  buyerName: string;
  itemTitle: string;
  quantity: number;
  itemImageUrl?: string | null;
  itemPrice?: number | null;
  message?: string | null;
  /** The Account page's gift emails choice. */
  settingsUrl?: string | null;
  dashboardLink: string;
  /** Set when this is the first gift from a store registry whose welcome box needs one. */
  welcomeBox?: { storeName: string; boxName: string; perksLink: string } | null;
}): string {
  const welcomeBlock = opts.welcomeBox
    ? `<p style="background:#EAFBF5;border:1px solid #A0E4D4;border-radius:12px;padding:12px 14px;color:#074D31;">This is the first gift from your ${escapeHtml(opts.welcomeBox.storeName)} registry, so you may be able to request your ${escapeHtml(opts.welcomeBox.storeName)} ${escapeHtml(opts.welcomeBox.boxName)} now. ${emailLink(opts.welcomeBox.perksLink, "See your store perks")}</p>`
    : "";

  return emailLayout({
    preheader: opts.message ? `"${opts.message}"` : `${opts.itemTitle}, from ${opts.buyerName}.`,
    eyebrow: opts.registryTitle,
    heading: `${opts.buyerName} got you a gift`,
    body: `
      ${emailItemCard({
        title: opts.itemTitle,
        imageUrl: opts.itemImageUrl,
        details: itemDetails({ quantity: opts.quantity, price: opts.itemPrice }),
      })}
      ${opts.message ? emailQuote(opts.message, opts.buyerName) : ""}
      ${welcomeBlock}
      ${emailButton(opts.dashboardLink, "See your gifts")}`,
    footer: managerFooter(opts.registryTitle, opts.settingsUrl),
  });
}

/** Sent to the owners and managers when a guest says they sent the money for an item the owners bought. */
export function itemCoveredOwnerHtml(opts: {
  ownerName: string;
  registryTitle: string;
  buyerName: string;
  itemTitle: string;
  quantity: number;
  /** Price times quantity. Null when the item has no price. */
  amount: number | null;
  itemImageUrl?: string | null;
  message?: string | null;
  /** The Account page's gift emails choice. */
  settingsUrl?: string | null;
  dashboardLink: string;
}): string {
  const sent = opts.amount != null ? formatPrice(opts.amount) : "money";

  return emailLayout({
    preheader: `It went straight to you, so look for it in Venmo, PayPal or Zelle.`,
    eyebrow: opts.registryTitle,
    heading: `${opts.buyerName} gifted the ${opts.itemTitle}`,
    body: `
      ${emailItemCard({ title: opts.itemTitle, imageUrl: opts.itemImageUrl, details: itemDetails({ quantity: opts.quantity }) })}
      <p>They sent you ${sent} for it. It went straight to you, so look for it in Venmo, PayPal or Zelle.</p>
      ${opts.message ? emailQuote(opts.message, opts.buyerName) : ""}
      ${emailButton(opts.dashboardLink, "See your gifts")}`,
    footer: managerFooter(opts.registryTitle, opts.settingsUrl),
  });
}

/** Sent to the owners and managers when a guest gives to a gift fund. */
export function cashFundContributionOwnerHtml(opts: {
  ownerName: string;
  registryTitle: string;
  buyerName: string;
  fundTitle: string;
  amount: number;
  message?: string | null;
  /** The Account page's gift emails choice. */
  settingsUrl?: string | null;
  dashboardLink: string;
}): string {
  const formatted = formatPrice(opts.amount);

  return emailLayout({
    preheader: opts.message ? `"${opts.message}"` : `For ${opts.fundTitle}.`,
    eyebrow: opts.registryTitle,
    heading: `${opts.buyerName} gave ${formatted}`,
    body: `
      <p>It's for your gift fund <strong>${escapeHtml(opts.fundTitle)}</strong>. Look for it in Venmo, PayPal or Zelle.</p>
      ${opts.message ? emailQuote(opts.message, opts.buyerName) : ""}
      ${emailButton(opts.dashboardLink, "See your gifts")}`,
    footer: managerFooter(opts.registryTitle, opts.settingsUrl),
  });
}

/** Sent to the owners and managers when a guest suggests something for the list. */
export function newSuggestionOwnerHtml(opts: {
  ownerName: string;
  registryTitle: string;
  suggestedByName: string;
  title: string;
  price?: number | null;
  notes?: string | null;
  /** The list's page, where suggestions are accepted or declined. */
  listUrl?: string;
}): string {
  return emailLayout({
    preheader: opts.notes ? `"${opts.notes}"` : `Add it to the list, or decline it.`,
    eyebrow: opts.registryTitle,
    heading: `${opts.suggestedByName} suggested a gift`,
    body: `
      ${emailItemCard({ title: opts.title, details: itemDetails({ price: opts.price }) })}
      ${opts.notes ? emailQuote(opts.notes, opts.suggestedByName) : ""}
      <p>Add it to the list, or decline it.</p>
      ${opts.listUrl ? emailButton(opts.listUrl, "See the suggestion") : ""}`,
    footer: managerFooter(opts.registryTitle),
  });
}

/**
 * Sent to a list's owner when a guest asks where to send a gift. It never
 * names the gift, since an owner can hide gifts from themselves.
 */
export function addressRequestOwnerHtml(opts: {
  name: string;
  /** Where the address would go. */
  email: string;
  registryTitle: string;
  answerUrl: string;
}): string {
  return emailLayout({
    preheader: "Nothing is shared unless you send it.",
    eyebrow: opts.registryTitle,
    heading: `${opts.name} asked where to send you a gift`,
    body: `
      <p>If you send your address, it goes only to <strong>${escapeHtml(opts.email)}</strong>. Check that you know them first.</p>
      ${emailButton(opts.answerUrl, "Send or decline")}`,
    footer: `You're getting this because someone with the link to ${escapeHtml(opts.registryTitle)} asked for your address. Nothing is shared unless you send it.`,
  });
}

/** Sent to the guest who asked, once the list's owner sends their address. */
export function addressSentGuestHtml(opts: {
  /** The owner's name as the list shows it. */
  ownerName: string;
  registryTitle: string;
  address: string;
  /** Null when the list is private now. */
  listUrl: string | null;
}): string {
  return emailLayout({
    preheader: `For your gift from ${opts.registryTitle}.`,
    eyebrow: opts.registryTitle,
    heading: `${opts.ownerName} sent you their address`,
    body: `
      ${addressBlock(opts.address)}
      ${opts.listUrl ? emailButton(opts.listUrl, "Go to the list") : ""}`,
    footer: `You're getting this because someone entered your email address to ask where to send a gift from ${escapeHtml(opts.registryTitle)} on Regibee. If that wasn't you, you can ignore this email.`,
  });
}

/**
 * A list's manager thanks someone for a gift: a heart, with their own words
 * if they wrote any. Under it is the gift, and what the giver wrote with it.
 */
export function giftThanksHtml(opts: {
  senderName: string;
  /** Their own words. Null when they sent only the heart. */
  body: string | null;
  giftTitle: string;
  imageUrl?: string | null;
  quantity?: number;
  /** What the giver wrote with the gift. */
  giftMessage?: string | null;
  /** Null when the list is private now. */
  list: { title: string; url: string } | null;
  /** A manager marked the gift, so the giver didn't give it on Regibee. */
  recorded?: boolean;
}): string {
  const quantity = opts.quantity ?? 1;
  const sender = escapeHtml(opts.senderName);
  const where = opts.list ? escapeHtml(opts.list.title) : null;
  const why = opts.recorded
    ? `${sender} added your gift to ${where ?? "their list"} on Regibee.`
    : `you gave ${where ? `a gift from ${where}` : "this gift"} on Regibee.`;
  return emailLayout({
    preheader: opts.body?.slice(0, 120) || `For “${opts.giftTitle}”.`,
    eyebrow: opts.list?.title,
    heading: `❤️ ${opts.senderName} says thank you`,
    body: `
      ${opts.body ? emailQuote(opts.body, opts.senderName) : ""}
      <p style="${EMAIL_SMALL_STYLE}margin:16px 0 8px;">Your gift</p>
      ${emailItemCard({ title: opts.giftTitle, imageUrl: opts.imageUrl, details: quantity > 1 ? `${quantity} of them` : null })}
      ${opts.giftMessage ? `<p style="${EMAIL_SMALL_STYLE}">You wrote: “${multiline(opts.giftMessage)}”</p>` : ""}
      ${emailLinks([{ href: opts.list?.url, label: "See the list" }])}`,
    footer: `Reply to this email to reach ${sender}. You're getting this because ${why}`,
  });
}

/**
 * Sent once, the day after an event, to the owner of a list that hid what was
 * reserved from them: the gifts reserved before the event are revealed.
 */
export function giftsRevealedOwnerHtml(opts: {
  ownerName: string;
  registryTitle: string;
  eventTitle: string;
  giftCount: number;
  /** The list's Gift Activity tab. */
  listUrl: string;
  /** The list hid gifts only for the event, and now shows its owner everything again. */
  showsEverything?: boolean;
}): string {
  const gifts = plural(opts.giftCount, "1 gift", `${opts.giftCount} gifts`);
  const title = escapeHtml(opts.registryTitle);
  const event = escapeHtml(opts.eventTitle);
  return emailLayout({
    preheader: `${gifts} from ${opts.eventTitle}. See what people picked, and who to thank.`,
    eyebrow: opts.registryTitle,
    heading: "Your gifts aren't a secret anymore",
    body: `
      <p>${event} is over, so you can see what was reserved from your list. <strong>${gifts}</strong> came from it.</p>
      <p>See what people picked, and who to thank.</p>
      ${emailButton(opts.listUrl, "See your gifts")}
      <p style="${EMAIL_SMALL_STYLE}">${
        opts.showsEverything
          ? "Your list shows you everything again, as you had it before."
          : "Anything reserved from now on stays hidden from you, as before."
      }</p>`,
    footer: opts.showsEverything
      ? `You're getting this because ${event} hid what was reserved on ${title} from you.`
      : `You're getting this because ${title} hides what's been reserved from you and was part of ${event}.`,
  });
}

/**
 * Tells an event's host that a guest chose to see the gifts on their own
 * wishlist while the event hides them (src/lib/event-holds-server.ts).
 */
export function giftsShownHostHtml(opts: {
  hostName: string;
  ownerName: string;
  registryTitle: string;
  eventTitle: string;
  /** "gifted": what's been taken. "full": everything, with who gave what. */
  level: "gifted" | "full";
}): string {
  const what = opts.level === "full" ? "everything on it, including who gave what" : "what's been taken, but not who gave it";
  return emailLayout({
    preheader: `Gifts on ${opts.registryTitle} may not be a surprise anymore.`,
    eyebrow: opts.eventTitle,
    heading: `${opts.ownerName} chose to see their gifts`,
    body: `
      <p>Hi ${escapeHtml(opts.hostName)},</p>
      <p>${escapeHtml(opts.eventTitle)} hides gifts from the people they're for. ${escapeHtml(opts.ownerName)} changed ${escapeHtml(opts.registryTitle)} to show ${what}.</p>
      <p>Gifts reserved from it may not be a surprise anymore.</p>`,
    footer: `You're getting this because you host ${escapeHtml(opts.eventTitle)} on Regibee.`,
  });
}

// ── Store perks ──────────────────────────────────────────────

export function completionDiscountOwnerHtml(opts: {
  ownerName: string;
  registryTitle: string;
  /** Stores whose completion discount may have opened, with the discount. */
  stores: { name: string; amount: string }[];
  perksLink: string;
}): string {
  const items = opts.stores
    .map((s) => `<li><strong>${escapeHtml(s.name)}</strong>: ${escapeHtml(s.amount)}</li>`)
    .join("");
  const one = opts.stores.length === 1;

  return emailLayout({
    preheader: "A discount on what's still left on your store registry.",
    eyebrow: opts.registryTitle,
    heading: one ? "Your completion discount may be open" : "Your completion discounts may be open",
    body: `
      <p>Your due date is coming up, so ${one ? "this store's discount" : "these stores' discounts"} on what's still left on your store registry may be open now.</p>
      <ul style="padding-left:20px;margin:12px 0;">${items}</ul>
      <p>Rules differ by store, so check ${one ? "the store's" : "each store's"} terms before you buy.</p>
      ${emailButton(opts.perksLink, "See your store perks")}`,
    footer: `You're getting this because you linked store registries to ${escapeHtml(opts.registryTitle)}. You can turn off these emails on its Store perks tab.`,
  });
}

// ── Invitations ──────────────────────────────────────────────

export function managerInviteSubject(inviterName: string, registryTitle: string): string {
  return `${inviterName} invited you to manage "${registryTitle}"`;
}

export function managerInviteHtml(opts: {
  inviterName: string;
  registryTitle: string;
  inviteUrl: string;
}): string {
  return emailLayout({
    preheader: `${opts.inviterName} invited you to help manage it on Regibee.`,
    eyebrow: `From ${opts.inviterName}`,
    heading: `Help manage ${opts.registryTitle}`,
    body: `
      <p><strong>${escapeHtml(opts.inviterName)}</strong> invited you to help manage <strong>${escapeHtml(opts.registryTitle)}</strong>. You'll be able to add and edit items and see gift activity.</p>
      ${emailButton(opts.inviteUrl, "Accept the invite")}
      ${emailCopyLink(opts.inviteUrl)}`,
    footer: `You're getting this because ${escapeHtml(opts.inviterName)} entered your email address on Regibee. The invite expires in 7 days. If you don't know them, you can ignore this email.`,
  });
}

// ── Follows ──────────────────────────────────────────────────

export function followRequestHtml(opts: {
  followerName: string;
  profileUrl: string;
  reviewUrl: string;
  settingsUrl: string;
}): string {
  return emailLayout({
    preheader: "Approve, decline or block them from your account page.",
    heading: `${opts.followerName} wants to follow you`,
    body: `
      <p>If you approve, they'll see the lists you show to followers on your profile, as well as the ones you show to everyone. If you don't know them, you can decline the request or block them.</p>
      ${emailButton(opts.reviewUrl, "Review request")}
      ${emailLinks([{ href: opts.profileUrl, label: `See ${opts.followerName}'s profile` }])}`,
    footer: `You're getting this because someone asked to follow you on Regibee. ${emailLink(opts.settingsUrl, "Turn off these emails")}`,
  });
}

export function followInviteSubject(inviterName: string): string {
  return `${inviterName} wants to follow you on Regibee`;
}

export function followInviteHtml(opts: {
  inviterName: string;
  /**
   * The inviter's confirmed address. Anyone can sign up with any name, so this
   * is how the reader can tell who's really asking.
   */
  inviterEmail: string | null;
  inviteUrl: string;
}): string {
  const name = escapeHtml(opts.inviterName);
  return emailLayout({
    preheader: "Regibee is a gift list for babies, birthdays and other occasions.",
    heading: `${opts.inviterName} wants to follow you on Regibee`,
    body: `${
      opts.inviterEmail
        ? `
      <p>${name}'s email address is <strong>${escapeHtml(opts.inviterEmail)}</strong>. Anyone can sign up with any name, so check that you know this address before you say yes.</p>`
        : ""
    }
      <p>Regibee is a gift list for babies, birthdays and other occasions. If you say yes, ${name} will see the lists you choose to show on your profile.</p>
      <p>You can say yes with a free account, and remove them as a follower whenever you like.</p>
      ${emailButton(opts.inviteUrl, "See the invite")}
      ${emailCopyLink(opts.inviteUrl)}`,
    footer: `You're getting this because ${name} entered your email address on Regibee. If you don't know them, you can ignore this email. The invite expires in 30 days.`,
  });
}

// ── Birthdays ────────────────────────────────────────────────

export interface BirthdayReminderEntry {
  /** "Glinda Upland", or a child's name. */
  name: string;
  /** The birthday, YYYY-MM-DD. */
  date: string;
  /** For a child's list: the parent who keeps it. */
  parentName?: string;
  linkUrl: string;
  /** What the link opens: their wishlist, or their profile. */
  linkTo: "list" | "profile";
  /** The reader's own gift ideas for them: how many, never which. */
  savedIdeas?: SavedIdeas;
}

/** "Glinda", "Glinda and Oz", "Glinda, Oz and Toto". */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The subject of a birthday reminder. */
export function birthdayReminderSubject(birthdays: { name: string }[], days: number): string {
  const names = birthdays.map((b) => b.name);
  return names.length === 1
    ? `${names[0]}'s birthday is in ${days} days`
    : `${joinNames(names)} have birthdays in ${days} days`;
}

/**
 * Sent 10 days before the birthday of someone the reader follows, who
 * approved them. One email covers every birthday on that day.
 *
 * It says how many gift ideas the reader saved for them, in the body only.
 * The subject and the inbox preview can be read over a shoulder, so they
 * never mention ideas.
 */
export function birthdayReminderHtml(opts: {
  toName: string | null;
  days: number;
  birthdays: BirthdayReminderEntry[];
  /** The reader's Gift ideas page. */
  ideasUrl: string;
  settingsUrl: string;
}): string {
  const linkLabel = (b: BirthdayReminderEntry) =>
    b.linkTo === "list" ? `See ${b.name}'s wishlist` : `See ${b.name}'s profile`;
  const whose = (b: BirthdayReminderEntry) =>
    `<strong>${escapeHtml(b.name)}</strong>${b.parentName ? ` (${escapeHtml(b.parentName)}'s list)` : ""}`;
  const ideas = (b: BirthdayReminderEntry) => (b.savedIdeas ? emailLink(opts.ideasUrl, savedIdeasText(b.savedIdeas)) : "");
  const date = formatBirthdayDate(opts.birthdays[0].date);
  const one = opts.birthdays.length === 1;

  const body = one
    ? (() => {
        const b = opts.birthdays[0];
        return `
      <p>${whose(b)} has a birthday on ${escapeHtml(date)}.</p>
      <p>${
        b.linkTo === "list"
          ? "Their wishlist shows what they'd love and what's already taken, with their sizes and the things to skip."
          : "Their profile has their wishlists, their sizes and the things to skip."
      }</p>
      ${emailButton(b.linkUrl, linkLabel(b))}${b.savedIdeas ? `\n      <p>${ideas(b)}. Only you can see them.</p>` : ""}`;
      })()
    : `
      <p>On ${escapeHtml(date)}:</p>
      <ul style="padding-left:20px;margin:12px 0;">
        ${opts.birthdays
          .map((b) => `<li style="margin-bottom:8px;">${whose(b)}: ${emailLink(b.linkUrl, linkLabel(b))}${b.savedIdeas ? `<br/>${ideas(b)}` : ""}</li>`)
          .join("\n        ")}
      </ul>
      <p>Each wishlist shows what they'd love and what's already taken.</p>`;

  return emailLayout({
    preheader: one ? `On ${date}. See what they'd love.` : `On ${date}. See what they'd love.`,
    heading: one
      ? `${opts.birthdays[0].name}'s birthday is in ${opts.days} days`
      : `${opts.birthdays.length} birthdays in ${opts.days} days`,
    body,
    footer: `You're getting this because you follow ${one ? "them" : "these people"} on Regibee and they shared their birthday with their followers. ${emailLink(opts.settingsUrl, "Turn off birthday emails")}`,
  });
}

// ── Events ───────────────────────────────────────────────────

// EventEmailDetails lives in src/lib/event-sends.ts, so the phone app can share it.
export type { EventEmailDetails };

/** "Saturday, March 14 · 2 – 5 PM", for the inbox preview. */
function whenLine(event: EventEmailDetails): string {
  return [event.date, event.time].filter(Boolean).join(" · ");
}

/** Links that add the event to a calendar: Google's, and its .ics file for Apple Calendar and Outlook. */
interface CalendarLinks {
  google?: string | null;
  ics?: string | null;
  /** The words over them: "Add to calendar" by default. */
  label?: string;
}

/**
 * The event's date and place in a shaded box. The calendar and map buttons
 * sit at the right of their own row. Each row is a table of its own, since
 * mail apps don't support flexbox, and so the wide calendar buttons don't
 * narrow the address under them.
 */
function eventFactsBlock(event: EventEmailDetails, colors: EmailColors = EMAIL_COLORS, calendar?: CalendarLinks): string {
  const rows: { words: string; buttons?: string }[] = [];
  if (event.date) {
    const links = [
      calendar?.google ? emailSmallButton(calendar.google, "Google", colors) : "",
      // The same file for both. One "Apple or Outlook" button is too wide for a small phone.
      calendar?.ics ? emailSmallButton(calendar.ics, "Apple", colors) : "",
      calendar?.ics ? emailSmallButton(calendar.ics, "Outlook", colors) : "",
    ].filter(Boolean);
    rows.push({
      words: `<strong>When:</strong> ${escapeHtml(event.date)}${event.time ? `<br/>${escapeHtml(event.time)}` : ""}`,
      buttons:
        links.length > 0
          ? `<span style="font-size:13px;color:${EMAIL_MUTED};">${escapeHtml(calendar?.label ?? "Add to calendar")}</span><br/>${links.join("<br/>")}`
          : "",
    });
  }
  if (event.locationName || event.locationAddress) {
    const place = [event.locationName, event.locationAddress]
      .filter(Boolean)
      .map((part) => multiline(part!))
      .join("<br/>");
    rows.push({
      words: `<strong>Where:</strong> ${place}`,
      buttons: event.mapUrl ? emailSmallButton(event.mapUrl, "Map", colors) : "",
    });
  }
  if (event.videoUrl) rows.push({ words: `<strong>Join online:</strong> <span style="word-break:break-word;">${emailLink(event.videoUrl, event.videoUrl, colors)}</span>` });
  if (rows.length === 0) return "";
  const cell = `font-family:${EMAIL_FONT_FAMILY};vertical-align:top;font-size:15px;line-height:1.6;color:${EMAIL_TEXT};`;
  const tables = rows.map(
    ({ words, buttons }, i) =>
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;${i > 0 ? "margin-top:16px;" : ""}"><tr><td style="${cell}">${words}</td>${
        buttons ? `<td align="right" width="1%" style="${cell}padding-left:12px;text-align:right;white-space:nowrap;">${buttons}</td>` : ""
      }</tr></table>`,
  );
  return `<div style="${emailBoxStyle(colors)}">${tables.join("")}</div>`;
}

/**
 * A line about the sign-up sheet or the gift exchange, such as "Gift
 * exchange: join when you RSVP." The default's label is bold. A host's own
 * words are shown as they wrote them.
 */
function labeledLine(words: string, fallback: string): string {
  if (!fallback) return "";
  if (words) return `<p>${multiline(words)}</p>`;
  const label = fallback.lastIndexOf(": ") + 1;
  return `<p><strong>${escapeHtml(fallback.slice(0, label))}</strong>${escapeHtml(fallback.slice(label))}</p>`;
}

function answersBlock(heading: string, answers: { label: string; value: string }[] | undefined): string {
  if (!answers || answers.length === 0) return "";
  const rows = answers
    .map((a) => `<li><strong>${escapeHtml(answerLabel(a.label))}</strong> ${escapeHtml(a.value)}</li>`)
    .join("");
  return `<p style="margin-bottom:0;">${escapeHtml(heading)}</p><ul style="margin:4px 0 16px;padding-left:20px;">${rows}</ul>`;
}

function signupList(claims: string[]): string {
  if (claims.length === 0) return "";
  return `<ul style="margin:4px 0 16px;padding-left:20px;">${claims.map((c) => `<li>${escapeHtml(c)}</li>`).join("")}</ul>`;
}

function guestListFooter(hostName: string, eventTitle: string): string {
  return `Reply to this email to reach ${escapeHtml(hostName)}. You're getting this because you're on the guest list for ${escapeHtml(eventTitle)} on Regibee.`;
}

/**
 * What a send adds to the invitation email (src/lib/event-sends.ts): its kind,
 * the host's choices, and what those choices need.
 */
export interface InvitationSend {
  kind: SendKind;
  content: SendContent;
  /** The first names the greeting uses (greetingName), or null to leave it out. */
  greeting?: string | null;
  /** The invitation's design as a picture (src/app/api/event-card), for content.hero "design". */
  designUrl?: string | null;
  /** The event's gift lists and note. */
  gifts?: SendGifts | null;
  /** The event's colors (eventEmailColors). Regibee's without them. */
  colors?: EmailColors | null;
  /** Who a reply reaches, for the last line (replyNames). */
  replyNames?: string[] | null;
}

/** The design's picture, without its "Hosted by" line when the host left that out (src/app/api/event-card). */
function cardUrl(url: string, hosts: boolean): string {
  return hosts ? url : `${url}${url.includes("?") ? "&" : "?"}hosts=0`;
}

/**
 * The invitation a host emails to a guest, the save the date, and the
 * reminder to guests who haven't replied. The picture and the button open the
 * guest's own RSVP link, and the gift line opens `giftsUrl`. With `send`, the host's
 * choices for that send decide the words, the picture, the greeting and which
 * lines show. Without it, it's the invitation or reminder as it was before
 * sends.
 *
 * The last line, under the card, says whose link it is and who a reply
 * reaches. It names the host, not the From name they typed. They can change it
 * or leave it out: "via Regibee" in the From line and the wordmark still say
 * where the email came from.
 */
export function eventInvitationHtml(opts: {
  guestName: string;
  /** Who's sending it: the host's name. */
  hostName: string;
  event: EventEmailDetails;
  /** The host's own words, shown as they wrote them. Ignored with `send`, which has its own. */
  message?: string | null;
  rsvpUrl: string;
  /**
   * Where the gift line goes (sendGiftsPath), used only when the email shows
   * one. It's required so a new caller can't send guests to the wrong page
   * without an error: the line once opened the RSVP by mistake.
   */
  giftsUrl: string;
  /** Adds the event to Google Calendar. Null when it has no date. */
  calendarUrl?: string | null;
  /** The event's .ics file, for Apple Calendar and Outlook. */
  icsUrl?: string | null;
  reminder?: boolean;
  /** For a reminder: the host's own note, which takes the place of the line about them. */
  note?: string | null;
  send?: InvitationSend;
}): string {
  const { event } = opts;
  const send: InvitationSend = opts.send ?? {
    kind: opts.reminder ? "reminder" : "invitation",
    content: {
      subject: "",
      message: (opts.reminder ? opts.note : opts.message)?.trim() ?? "",
      hero: event.imageUrl ? "picture" : "none",
      greeting: false,
      details: true,
      replyBy: true,
      gifts: false,
      giftsVia: "link",
      extras: true,
      button: "",
      from: "",
      replyTo: null,
      words: NO_SEND_WORDS,
      leftOut: [],
      offered: null,
    },
  };
  const { kind, content, gifts } = send;
  const { words } = content;
  const colors = send.colors ?? EMAIL_COLORS;
  const reminder = kind === "reminder";
  const saveTheDate = kind === "save_the_date";
  const ownMessage = kind === "message";
  const mealTrain = Boolean(event.signup?.mealTrain);
  const fromName = sendFromName(content, opts.hostName);
  const defaults = defaultSendWords(kind, { fromName, event, gifts, hostName: opts.hostName, replyNames: send.replyNames });

  // The picture that leads the email: the design, or the host's own picture.
  // The title, date, place and button stay as text under it, since many email
  // apps hide pictures until the reader allows them.
  const picture =
    content.hero === "design" ? send.designUrl && cardUrl(send.designUrl, hostsOnCard(content)) : content.hero === "picture" ? event.imageUrl : null;

  const greeting =
    content.greeting && send.greeting ? `<p>${escapeHtml(greetingLine(words.greeting, send.greeting))}</p>` : "";
  // A reminder from before sends says why it came when it has no words. In a
  // send, an empty message is the host's choice.
  const message = content.message
    ? `<p>${multiline(content.message)}</p>`
    : reminder && !opts.send
      ? mealTrain
        ? `<p>${escapeHtml(fromName)} is still looking for help.</p>`
        : `<p>${escapeHtml(fromName)} would love to know if you can make it.</p>`
      : "";
  const hostedWords = showsSendLine(content, "hosted") ? words.hosted || defaults.hosted : "";
  const hosted = hostedWords ? `<p style="color:${EMAIL_MUTED};">${escapeHtml(hostedWords)}</p>` : "";
  const facts = content.details ? eventFactsBlock(event, colors, { google: opts.calendarUrl, ics: opts.icsUrl }) : "";
  const rsvpBy =
    content.replyBy && !saveTheDate && event.rsvpBy
      ? `<p style="${EMAIL_SMALL_STYLE}">${escapeHtml(replyByLine(words.replyBy, event.rsvpBy))}</p>`
      : "";
  const giftWords =
    content.giftsVia === "mention" ? words.giftsMention || defaults.giftsMention : words.gifts || defaults.gifts;
  const giftLine =
    content.gifts && !saveTheDate && gifts
      ? [
          defaults.gifts ? `<p>${emailLink(opts.giftsUrl, giftWords, colors)}</p>` : "",
          gifts.note?.trim() ? `<p><strong>Gifts:</strong> ${multiline(gifts.note.trim())}</p>` : "",
        ].join("")
      : "";
  const extras =
    content.extras && !saveTheDate
      ? [
          showsSendLine(content, "signup") ? labeledLine(words.signup, defaults.signup) : "",
          showsSendLine(content, "exchange") ? labeledLine(words.exchange, defaults.exchange) : "",
        ].join("")
      : "";
  // What the host wrote comes right after "Hi Maria,", before the details.
  const body = `${greeting}${message}${hosted}${facts}`;

  return emailLayout({
    banner: picture ? { src: picture, alt: `${event.title} invitation`, href: opts.rsvpUrl } : null,
    colors,
    preheader: saveTheDate
      ? `Save the date${whenLine(event) ? `: ${whenLine(event)}` : ""}. The invitation will follow.`
      : ownMessage && content.message
        ? content.message.slice(0, 120)
        : whenLine(event) || `From ${fromName}.`,
    eyebrow: showsSendLine(content, "eyebrow") ? words.eyebrow || defaults.eyebrow : null,
    heading: showsSendLine(content, "heading") ? words.heading || defaults.heading : "",
    body: `
      ${body}
      ${emailButton(opts.rsvpUrl, content.button || defaultSendButton(kind, event), colors)}
      ${rsvpBy}
      ${giftLine}
      ${extras}
      ${words.closing ? `<p>${multiline(words.closing)}</p>` : ""}`,
    footer: showsSendLine(content, "footer") ? multiline(words.footer || defaults.footer) : null,
  });
}

const RSVP_PHRASES: Record<"yes" | "no" | "maybe" | "waitlist", string> = {
  yes: "You're going",
  maybe: "You might make it",
  no: "You can't make it",
  waitlist: "You're on the waitlist",
};

/**
 * Sent to a guest after they RSVP, when they gave an email address. A "yes"
 * that didn't fit under the event's limit is "waitlist".
 */
export function rsvpGuestConfirmationHtml(opts: {
  guestName: string;
  status: "yes" | "no" | "maybe" | "waitlist";
  partySize: number;
  event: EventEmailDetails;
  /** The guest's own link, to change the answer. */
  rsvpUrl: string;
  calendarUrl?: string | null;
  /** The event's .ics file, for Apple Calendar and Outlook. */
  icsUrl?: string | null;
  /** Whether the guest is in the event's gift exchange. */
  inExchange?: boolean;
  /** When everyone gives everyone: whether the guest has added a wishlist or gift ideas yet. */
  hasWishlist?: boolean;
  /** What the guest signed up for on the event's sign-up sheet. */
  signups?: string[];
  /** The guest's answers to the host's RSVP questions. */
  answers?: { label: string; value: string }[];
  accountOffer?: EmailAccountOffer | null;
}): string {
  const { event } = opts;
  const signups = opts.signups ?? [];
  const mealTrain = Boolean(event.signup?.mealTrain);
  const exchange =
    !event.exchange || !opts.inExchange
      ? ""
      : event.exchange.kind === "everyone"
        ? opts.hasWishlist === false
          ? `<p><strong>Add your wishlist</strong> on the invitation, so the others know what you'd like.</p>`
          : ""
        : `<p>You're in the gift exchange. We'll email you whose name you drew.</p>`;
  const party = opts.status !== "no" && opts.partySize > 1 ? ` (${opts.partySize} people)` : "";
  const thanks =
    opts.status === "no"
      ? "Thanks for letting the host know."
      : opts.status === "waitlist"
        ? "The event is full. If a spot opens up, you're in, and we'll email you."
        : opts.status === "maybe"
          ? "Thanks for letting the host know. If your plans firm up, change your answer anytime."
          : "Thanks for letting the host know. See you there!";
  const calendar = opts.status !== "waitlist" ? { google: opts.calendarUrl, ics: opts.icsUrl } : undefined;
  const heading = mealTrain
    ? opts.status === "no"
      ? "You can't help this time"
      : "You're signed up. Thank you!"
    : `${RSVP_PHRASES[opts.status]}${party}`;
  const signedUp =
    signups.length > 0
      ? `<p style="margin-bottom:0;"><strong>You signed up for:</strong></p>${signupList(signups)}${
          mealTrain ? "<p>The drop-off address is below. Only people who signed up see it.</p>" : ""
        }`
      : "";

  return emailLayout({
    preheader: opts.status === "no" ? "Thanks for letting the host know." : whenLine(event) || thanks,
    eyebrow: event.title,
    heading,
    body: `
      ${mealTrain ? "" : `<p>${thanks}</p>`}
      ${signedUp}
      ${answersBlock("Your answers:", opts.answers)}
      ${opts.status !== "no" ? eventFactsBlock(event, EMAIL_COLORS, calendar) : ""}
      ${exchange}
      ${emailButton(opts.rsvpUrl, "See the invitation")}
      <p style="${EMAIL_SMALL_STYLE}">Plans changed? Use the same link to change your RSVP.</p>
      ${accountOfferLine(opts.accountOffer)}`,
    footer: `You're getting this because you replied to an invitation on Regibee.`,
  });
}

/** Tells the host that a guest replied. */
export function rsvpHostNotificationHtml(opts: {
  hostName: string;
  guestName: string;
  status: "yes" | "no" | "maybe" | "waitlist";
  partySize: number;
  note?: string | null;
  eventTitle: string;
  /** Counts after this reply. */
  attending: number;
  pending: number;
  manageUrl: string;
  /** True when the guest wasn't on the list and added themselves from the event link. */
  newGuest?: boolean;
  /** What the guest signed up for on the sign-up sheet. */
  signups?: string[];
  /** A meal train: guests sign up to help instead of coming to something. */
  mealTrain?: boolean;
  /** The guest's answers to the RSVP questions. */
  answers?: { label: string; value: string }[];
}): string {
  const signups = opts.signups ?? [];
  const party = opts.partySize > 1 ? ` (${opts.partySize} people)` : "";
  const heading = opts.mealTrain
    ? opts.status === "no"
      ? `${opts.guestName} can't help this time`
      : `${opts.guestName} signed up to help`
    : opts.status === "yes"
      ? `${opts.guestName} is going${party}`
      : opts.status === "waitlist"
        ? `${opts.guestName} is on the waitlist${party}`
        : opts.status === "maybe"
          ? `${opts.guestName} might come${party}`
          : `${opts.guestName} can't make it`;
  const pendingText = plural(opts.pending, "1 guest hasn't", `${opts.pending} guests haven't`);
  const counts = opts.mealTrain
    ? ""
    : `So far, ${plural(opts.attending, "1 person is", `${opts.attending} people are`)} going and ${pendingText} replied.`;
  const signedUp =
    signups.length > 0 ? `<p style="margin-bottom:0;">They signed up for:</p>${signupList(signups)}` : "";

  return emailLayout({
    preheader: counts || opts.eventTitle,
    eyebrow: opts.eventTitle,
    heading,
    body: `
      ${opts.newGuest ? `<p style="color:${EMAIL_MUTED};">They RSVPed from the event link, so they're now on your guest list.</p>` : ""}
      ${signedUp}
      ${answersBlock("Their answers:", opts.answers)}
      ${opts.note ? emailQuote(opts.note, opts.guestName) : ""}
      ${counts ? `<p>${counts}</p>` : ""}
      ${emailButton(opts.manageUrl, "See your guest list")}`,
    footer: `You're getting this because this event's hosts asked to hear about RSVPs. You can turn these emails off on the event's Edit page.`,
  });
}

/** Sent to a guest on the waitlist when a spot opens and they're moved to going. */
export function waitlistAdmittedHtml(opts: {
  guestName: string;
  partySize: number;
  event: EventEmailDetails;
  /** The guest's own link, to see the invitation or change the answer. */
  rsvpUrl: string;
  calendarUrl?: string | null;
  icsUrl?: string | null;
}): string {
  const party = opts.partySize > 1 ? ` (${opts.partySize} people)` : "";
  return emailLayout({
    preheader: whenLine(opts.event) || "A spot opened up.",
    eyebrow: opts.event.title,
    heading: `You're in${party}`,
    body: `
      <p>A spot opened up, so you've moved off the waitlist. You're going!</p>
      ${eventFactsBlock(opts.event, EMAIL_COLORS, { google: opts.calendarUrl, ics: opts.icsUrl })}
      ${emailButton(opts.rsvpUrl, "See the invitation")}
      <p style="${EMAIL_SMALL_STYLE}">Can't make it anymore? Use the same link to change your RSVP, so someone else can have the spot.</p>`,
    footer: `You're getting this because you were on the waitlist for ${escapeHtml(opts.event.title)} on Regibee.`,
  });
}

// ── Requests to join ─────────────────────────────────────────
// An event set to "Ask to join" saves an RSVP from the plain link as a
// request (src/lib/event-rsvp-rules.ts). The hosts hear about each one, and
// the person who asked hears back when a host approves or declines it.

/** Tells a host that someone asked to join their event. */
export function joinRequestHostHtml(opts: {
  hostName: string;
  guestName: string;
  /** The answer they asked with. */
  answer: "yes" | "maybe";
  partySize: number;
  note?: string | null;
  eventTitle: string;
  /** Requests waiting, counting this one. */
  waiting: number;
  manageUrl: string;
  /** Their answers to the RSVP questions. */
  answers?: { label: string; value: string }[];
  /** A meal train: people sign up to help instead of coming to something. */
  mealTrain?: boolean;
}): string {
  const party = !opts.mealTrain && opts.partySize > 1 ? ` (${opts.partySize} people)` : "";
  const wants = opts.mealTrain ? "to help" : opts.answer === "maybe" ? "to join. They might come" : "to join";
  const waiting = opts.waiting > 1 ? `${opts.waiting} requests are waiting for you.` : "";
  return emailLayout({
    preheader: "Approve or decline it on your guest list.",
    eyebrow: opts.eventTitle,
    heading: `${opts.guestName} asked ${wants}${party}`,
    body: `
      <p>They're not on your guest list until you approve them. Until then, they don't see who's coming or the comments.</p>
      ${answersBlock("Their answers:", opts.answers)}
      ${opts.note ? emailQuote(opts.note, opts.guestName) : ""}
      ${waiting ? `<p>${waiting}</p>` : ""}
      ${emailButton(opts.manageUrl, "Approve or decline")}`,
    footer: `You're getting this because you host ${escapeHtml(opts.eventTitle)} on Regibee, and it asks people to request to join.`,
  });
}

/** Tells someone who asked to join that a host approved them. */
export function joinRequestApprovedHtml(opts: {
  guestName: string;
  /** What their answer saved as. A "yes" past the event's limit waits for a spot. */
  status: "yes" | "maybe" | "waitlist";
  partySize: number;
  event: EventEmailDetails;
  /** The guest's own link, to see the invitation or change the answer. */
  rsvpUrl: string;
  calendarUrl?: string | null;
  icsUrl?: string | null;
}): string {
  const party = opts.partySize > 1 ? ` (${opts.partySize} people)` : "";
  const heading =
    opts.status === "waitlist" ? `You're on the waitlist${party}` : opts.status === "maybe" ? "You're on the guest list" : `You're in${party}`;
  const line =
    opts.status === "waitlist"
      ? "The host approved your request, but the event is full. You'll get an email if a spot opens."
      : opts.status === "maybe"
        ? "The host approved your request. You said maybe, so let them know when you decide."
        : "The host approved your request. You're going!";
  return emailLayout({
    preheader: whenLine(opts.event) || "The host approved your request.",
    eyebrow: opts.event.title,
    heading,
    body: `
      <p>${line}</p>
      ${opts.status === "waitlist" ? "" : eventFactsBlock(opts.event, EMAIL_COLORS, { google: opts.calendarUrl, ics: opts.icsUrl })}
      ${emailButton(opts.rsvpUrl, "See the invitation")}
      <p style="${EMAIL_SMALL_STYLE}">This link is yours. Use it to change your RSVP.</p>`,
    footer: `You're getting this because you asked to join ${escapeHtml(opts.event.title)} on Regibee.`,
  });
}

/** Tells someone who asked to join that a host declined, kindly. */
export function joinRequestDeclinedHtml(opts: { guestName: string; eventTitle: string }): string {
  return emailLayout({
    preheader: "Thanks for asking.",
    eyebrow: opts.eventTitle,
    heading: "The host can't add you this time",
    body: `
      <p>Hi ${escapeHtml(opts.guestName)}, thanks for asking to join. The host isn't able to add more people to ${escapeHtml(opts.eventTitle)}, so you're not on the guest list.</p>
      <p style="color:${EMAIL_MUTED};">If you think this was a mistake, get in touch with the host.</p>`,
    footer: `You're getting this because you asked to join ${escapeHtml(opts.eventTitle)} on Regibee.`,
  });
}

// ── A guest asks to change their email ───────────────────────
// A guest on their own link can't change their email, but can send a new one
// for a host to approve (src/lib/guest-email-change.ts).

/** Tells a host that a guest asked to change their email. */
export function emailChangeHostHtml(opts: {
  hostName: string;
  guestName: string;
  /** The email the host has for them now, if any. */
  oldEmail: string | null;
  newEmail: string;
  eventTitle: string;
  manageUrl: string;
}): string {
  // A long address moves to its own line, and breaks only if it still does not fit, so it never pushes the card wider on a phone.
  const address = (email: string) => `<strong style="overflow-wrap:anywhere;word-break:break-word;">${escapeHtml(email)}</strong>`;
  // Each address ends its line, so no full stop is left alone on the next one.
  const change = opts.oldEmail
    ? `<p>Old email: ${address(opts.oldEmail)}<br>New email: ${address(opts.newEmail)}</p>`
    : `<p>New email: ${address(opts.newEmail)}</p>`;
  return emailLayout({
    preheader: "Approve or decline it on your guest list.",
    eyebrow: opts.eventTitle,
    heading: `${opts.guestName} asked to change their email`,
    body: `
      <p>Hi ${escapeHtml(opts.hostName)},</p>
      ${change}
      <p>${opts.oldEmail ? "Emails keep going to the old address until you approve it." : "They get no emails until you approve it."}</p>
      ${emailButton(opts.manageUrl, "Approve or decline")}`,
    footer: `You're getting this because you host ${escapeHtml(opts.eventTitle)} on Regibee.`,
  });
}

// ── Updates to guests (#100) ─────────────────────────────────

/** A message the host wrote to some of their guests. */
export function guestMessageHtml(opts: {
  guestName: string;
  hostName: string;
  eventTitle: string;
  /** The host's own words, shown as they wrote them. */
  body: string;
  rsvpUrl: string;
}): string {
  return emailLayout({
    preheader: opts.body.slice(0, 120),
    eyebrow: opts.eventTitle,
    heading: `A message from ${opts.hostName}`,
    body: `
      <div style="border-left:3px solid #004659;padding:4px 0 4px 14px;margin:0 0 16px;">${multiline(opts.body)}</div>
      ${emailLinks([{ href: opts.rsvpUrl, label: "See the invitation or change your RSVP" }])}`,
    footer: guestListFooter(opts.hostName, opts.eventTitle),
  });
}

/**
 * Someone replied to a guest's or a host's comments on the invitation. Each
 * person gets one of these a day at most, so it can hold several replies.
 */
export function commentRepliesHtml(opts: {
  eventTitle: string;
  /** Oldest first. `comment` is what the person getting the email wrote. */
  replies: { name: string; body: string; comment: string }[];
  /** The guest's own invitation at its comments, or the event's Comments tab for a host. */
  commentsUrl: string;
}): string {
  const who = [...new Set(opts.replies.map((reply) => reply.name))];
  return emailLayout({
    preheader: `${opts.replies[0]?.name}: ${opts.replies[0]?.body.slice(0, 120)}`,
    eyebrow: opts.eventTitle,
    heading: who.length === 1 ? `${who[0]} replied to you` : `${who.length} people replied to you`,
    body: `
      ${opts.replies
        .map(
          (reply) => `<p style="${EMAIL_SMALL_STYLE}margin:20px 0 0;">You wrote: “${multiline(clipLine(reply.comment))}”</p>
      ${emailQuote(reply.body, reply.name)}`,
        )
        .join("")}
      ${emailButton(opts.commentsUrl, "See the comments")}`,
    footer: `You're getting this because you commented on the invitation to ${escapeHtml(opts.eventTitle)} on Regibee. We send these once a day at most.`,
  });
}

/** Enough of a comment to tell which one it is. */
function clipLine(text: string, max = 140): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

/** Sent when the host changes the date, time or place. */
export function eventChangedHtml(opts: {
  guestName: string;
  hostName: string;
  event: EventEmailDetails;
  /** What changed, as "Date: Saturday, March 14, 2026 → Sunday, March 15, 2026". */
  changes: { label: string; before: string; after: string }[];
  rsvpUrl: string;
  calendarUrl?: string | null;
  /** The event's .ics file, for Apple Calendar and Outlook. */
  icsUrl?: string | null;
}): string {
  const { event } = opts;
  const rows = opts.changes
    .map(
      (c) =>
        `<li><strong>${escapeHtml(c.label)}:</strong> ${multiline(c.after)} <span style="color:${EMAIL_MUTED};">(was ${escapeHtml(c.before.replace(/\n/g, ", "))})</span></li>`,
    )
    .join("");
  const calendar = { google: opts.calendarUrl, ics: opts.icsUrl, label: "Add the new time" };
  return emailLayout({
    preheader: opts.changes.map((c) => `${c.label}: ${c.after.replace(/\n/g, ", ")}`).join(" · "),
    eyebrow: event.title,
    heading: `${opts.hostName} changed the details`,
    body: `
      <ul style="padding-left:20px;line-height:1.6;margin:0 0 12px;">${rows}</ul>
      ${eventFactsBlock(event, EMAIL_COLORS, calendar)}
      <p>If this changes your plans, change your RSVP so ${escapeHtml(opts.hostName)} knows.</p>
      ${emailButton(opts.rsvpUrl, "Change your RSVP")}`,
    footer: guestListFooter(opts.hostName, event.title),
  });
}

/** "Linda has", "Linda & Jo have". */
const hasOrHave = (name: string) => (/ (&|and) |,/.test(name) ? "have" : "has");

/**
 * The day before the event, to guests going or maybe, and to ones who haven't
 * replied while RSVPs are open. The host's picture or the invitation's design
 * leads it, as in the invitation, since guests look for it.
 */
export function dayBeforeReminderHtml(opts: {
  hostName: string;
  event: EventEmailDetails;
  /** The email's subject, which is its title too (dayBeforeSubject). */
  subject: string;
  /** Their answer, and how many people it's for (dayBeforeReply). */
  reply: DayBeforeReply;
  /** The host closed RSVPs at the deadline, so a change goes to them. */
  closed?: boolean;
  /** The invitation's design as a picture, for an event with no uploaded one. */
  designUrl?: string | null;
  /** The event's colors (eventEmailColors). */
  colors?: EmailColors | null;
  rsvpUrl: string;
  calendarUrl?: string | null;
  /** The event's .ics file, for Apple Calendar and Outlook. */
  icsUrl?: string | null;
  /** What the guest signed up to bring, as "Side (Mac and cheese)". */
  signups?: string[];
  /** The host's own note, such as where to park. */
  note?: string | null;
}): string {
  const { event, reply, closed } = opts;
  const colors = opts.colors ?? EMAIL_COLORS;
  const signups = opts.signups ?? [];
  const note = opts.note?.trim();
  const picture = event.imageUrl || opts.designUrl;
  const host = escapeHtml(opts.hostName);
  const update = (words: string) => emailLink(opts.rsvpUrl, words, colors);
  const answer =
    reply.status === "yes"
      ? `You RSVP'd <strong>Going</strong>${reply.people > 1 ? ` for <strong>${reply.people}</strong> people` : ""}.`
      : reply.status === "maybe"
        ? `You RSVP'd <strong>Maybe</strong>. Please ${closed ? "reply to this email" : update("update your RSVP")} so ${host} ${hasOrHave(opts.hostName)} an accurate count.`
        : `You haven't RSVP'd. Please ${update("update your RSVP")}.`;
  const bringing =
    signups.length > 0 ? `<p style="margin-bottom:0;"><strong>You're bringing:</strong></p>${signupList(signups)}` : "";
  const title = escapeHtml(event.title);
  return emailLayout({
    banner: picture ? { src: picture, alt: `${event.title} invitation`, href: opts.rsvpUrl } : null,
    colors,
    preheader: [event.time, event.locationName].filter(Boolean).join(" · ") || null,
    heading: opts.subject,
    body: `
      <p>${answer}</p>
      ${note ? emailQuote(note, opts.hostName, colors) : ""}
      ${eventFactsBlock(event, colors, { google: opts.calendarUrl, ics: opts.icsUrl })}
      ${bringing}
      ${emailButton(opts.rsvpUrl, "See the invitation", colors)}`,
    footer:
      reply.status === "yes"
        ? `Need to make changes? ${closed ? `Reply to this email to reach ${host}` : update("Update your RSVP")}.`
        : reply.status === "maybe"
          ? `You're getting this because you said you might go to ${title} on Regibee.`
          : `You're getting this because you're invited to ${title} on Regibee.`,
  });
}

export function eventCancelledSubject(eventTitle: string): string {
  return `Cancelled: ${eventTitle}`;
}

/** Sent to invited guests when the host cancels an event, or deletes one that hasn't happened yet. */
export function eventCancelledHtml(opts: {
  guestName: string;
  hostName: string;
  eventTitle: string;
  /** "Saturday, March 14, 2026", when the event had a date. */
  date?: string | null;
  /** What the host wrote when they cancelled. */
  note?: string | null;
  /**
   * The guest's link to the invitation, which still says it's cancelled.
   * Null when the host deleted the event, so the link no longer works.
   */
  invitationUrl?: string | null;
}): string {
  const when = opts.date ? ` on ${escapeHtml(opts.date)}` : "";
  return emailLayout({
    preheader: opts.note?.trim()
      ? opts.note.trim().slice(0, 120)
      : `${opts.hostName} cancelled it. Reply to this email to reach them.`,
    eyebrow: `From ${opts.hostName}`,
    heading: `${opts.eventTitle} is cancelled`,
    body: `
      <p>${escapeHtml(opts.hostName)} cancelled <strong>${escapeHtml(opts.eventTitle)}</strong>${when}.${opts.invitationUrl ? "" : " The invitation link no longer works."}</p>
      ${opts.note?.trim() ? emailQuote(opts.note.trim(), opts.hostName) : ""}
      ${opts.invitationUrl ? emailLinks([{ href: opts.invitationUrl, label: "See the invitation" }]) : ""}
      <p>If you have questions, reply to this email to reach ${escapeHtml(opts.hostName)}.</p>`,
    footer: `You're getting this because you were on the guest list for ${escapeHtml(opts.eventTitle)} on Regibee.`,
  });
}

/** Sent to a guest the host took off the sign-up sheet, or whose row or sheet the host removed. */
export function signupRemovedHtml(opts: {
  hostName: string;
  eventTitle: string;
  /** Who was signed up, when it's family the guest hears for. Null for the guest alone. */
  who?: string[] | null;
  /** What they were signed up for: "Side (Mac and cheese)" (describeClaim). */
  claims: string[];
  /** The whole sheet is gone, so there's nothing else to pick. */
  sheetGone: boolean;
  /** The guest's own link, where they sign up. */
  rsvpUrl: string;
}): string {
  const host = escapeHtml(opts.hostName);
  const who = opts.who?.length ? escapeHtml(joinNames(opts.who)) : null;
  return emailLayout({
    preheader: opts.claims.join(", "),
    eyebrow: opts.eventTitle,
    heading: opts.sheetGone
      ? "The sign-up sheet was removed"
      : `${opts.who?.length ? `${joinNames(opts.who)} ${opts.who.length === 1 ? "is" : "are"}` : "You're"} off the sign-up sheet`,
    body: `
      <p style="margin-bottom:0;">${
        opts.sheetGone
          ? `${host} removed the sign-up sheet for <strong>${escapeHtml(opts.eventTitle)}</strong>. ${who ?? "You"} had signed up for:`
          : `${host} took ${who ?? "you"} off the sign-up sheet for <strong>${escapeHtml(opts.eventTitle)}</strong>. ${who ? "They" : "You"} had signed up for:`
      }</p>
      ${signupList(opts.claims)}
      ${emailButton(opts.rsvpUrl, opts.sheetGone ? "See the invitation" : "Pick something else")}
      <p>If you have questions, reply to this email to reach ${host}.</p>`,
    footer: `You're getting this because ${who ?? "you"} signed up on the sheet for ${escapeHtml(opts.eventTitle)} on Regibee.`,
  });
}

/**
 * Sent to a guest whose gift was on an item the owners deleted. Deleting the
 * item deletes the gift, so this is the guest's only word of it.
 */
export function giftRemovedBuyerHtml(opts: {
  buyerName: string;
  itemTitle: string;
  parentName: string;
  registryTitle: string;
  /** The guest had said they bought it, rather than only reserving it. */
  bought: boolean;
  /** The list, when guests can still open it. */
  listUrl?: string | null;
}): string {
  const parent = escapeHtml(opts.parentName);
  return emailLayout({
    preheader: opts.bought
      ? `You'd already bought it, so tell ${midSentence(opts.parentName)} it's from you.`
      : "You don't need to buy it.",
    eyebrow: opts.registryTitle,
    heading: `${opts.itemTitle} was taken off the list`,
    body: `
      <p>${parent} took <strong>${escapeHtml(opts.itemTitle)}</strong> off <em>${escapeHtml(opts.registryTitle)}</em>, so your ${opts.bought ? "gift" : "reservation"} is gone from the list too.</p>
      <p>${
        opts.bought
          ? `You'd already said you bought it. If it's on its way, tell ${escapeHtml(midSentence(opts.parentName))} it's from you, since the list no longer shows it.`
          : "You don't need to buy it. You could pick something else."
      }</p>
      ${opts.listUrl ? emailButton(opts.listUrl, "See the list") : ""}`,
    footer: `You're getting this because you ${opts.bought ? "gave" : "reserved"} a gift on ${escapeHtml(opts.registryTitle)}.`,
  });
}

// ── Accounts ─────────────────────────────────────────────────

/** Sent once, right after someone confirms their new account's email address. */
export function welcomeHtml(opts: {
  name: string | null;
  /** The New page, where a list starts. */
  newListUrl: string;
  /** The Events tab. */
  eventsUrl: string;
}): string {
  const step = (title: string, text: string) =>
    `<p style="margin:0 0 12px;"><strong>${escapeHtml(title)}</strong><br/>${text}</p>`;
  return emailLayout({
    preheader: "Make a list, add things from any store, and share the link.",
    heading: opts.name ? `Welcome to Regibee, ${opts.name}` : "Welcome to Regibee",
    body: `
      <p>Here's how to get started.</p>
      ${step("Make a list", "A baby registry, a birthday wishlist, a Christmas list or anything else.")}
      ${step("Add things from any store", "Paste a product's link, or add it from the store's page with the Regibee extension for Chrome.")}
      ${step("Share the link", "Guests reserve gifts without making an account, so nobody gets two of the same thing.")}
      ${emailButton(opts.newListUrl, "Make a list")}
      <p>Planning a party? ${emailLink(opts.eventsUrl, "Make an event")} to send invitations and collect RSVPs.</p>`,
    footer: "You're getting this because you made a Regibee account. We only email you about your lists, your events and people you follow.",
  });
}

/** Tells someone their request to follow was approved. */
export function followApprovedHtml(opts: {
  followeeName: string;
  profileUrl: string;
}): string {
  return emailLayout({
    preheader: "You can see the lists they show to followers.",
    heading: `${opts.followeeName} approved your follow request`,
    body: `
      <p>You can now see the lists ${escapeHtml(opts.followeeName)} shows to followers on their profile, and you'll hear about their birthday if they share it.</p>
      ${emailButton(opts.profileUrl, `See ${opts.followeeName}'s profile`)}`,
    footer: "You're getting this because you asked to follow someone on Regibee.",
  });
}

// ── Gift summaries ───────────────────────────────────────────

/** One gift in the daily summary or the thank-you reminder. */
export interface GiftSummaryRow {
  /** "Auntie Glinda", or "Secret Santa". */
  shownName: string;
  title: string;
  kind: "given" | "covered" | "fund";
  quantity: number;
  amount: number | null;
  message: string | null;
  imageUrl: string | null;
}

function giftSummaryRow(gift: GiftSummaryRow): string {
  const what =
    gift.kind === "fund"
      ? `gave ${gift.amount != null ? formatPrice(gift.amount) : "money"}`
      : gift.kind === "covered"
        ? `sent you ${gift.amount != null ? formatPrice(gift.amount) : "money"}`
        : gift.quantity > 1
          ? `got you ${gift.quantity}`
          : "got you this";
  const details = `${gift.shownName} ${what}`;
  return `${emailItemCard({ title: gift.title, imageUrl: gift.imageUrl, details })}${
    gift.message ? emailQuote(gift.message, gift.shownName) : ""
  }`;
}

/** Once a day, to a manager who chose one summary instead of an email per gift. */
export function giftDigestHtml(opts: {
  lists: { title: string; url: string; gifts: GiftSummaryRow[] }[];
  settingsUrl: string;
}): string {
  const count = opts.lists.reduce((sum, l) => sum + l.gifts.length, 0);
  const one = opts.lists.length === 1;
  const sections = opts.lists
    .map(
      (list) => `
      ${one ? "" : `<h2 style="margin:24px 0 12px;font-size:17px;">${escapeHtml(list.title)}</h2>`}
      ${list.gifts.map(giftSummaryRow).join("\n")}
      ${emailButton(list.url, one ? "See your gifts" : `See ${list.title}`)}`,
    )
    .join(`<hr style="border:0;border-top:1px solid #E6ECEE;margin:24px 0;" />`);
  return emailLayout({
    preheader: opts.lists
      .flatMap((l) => l.gifts.map((g) => g.shownName))
      .filter((name, i, all) => all.indexOf(name) === i)
      .join(", "),
    eyebrow: one ? opts.lists[0].title : "Since yesterday",
    heading: count === 1 ? "1 new gift" : `${count} new gifts`,
    body: sections,
    footer: `You're getting one email a day because you chose that for gift emails. ${emailLink(opts.settingsUrl, "Change it")}`,
  });
}

/** A few days after a list's date, to its managers: who gave what, so they can say thanks. */
export function thanksReminderHtml(opts: {
  registryTitle: string;
  gifts: GiftSummaryRow[];
  listUrl: string;
  settingsUrl: string;
}): string {
  const givers = opts.gifts
    .map((g) => g.shownName)
    .filter((name, i, all) => all.indexOf(name) === i && name);
  const count = opts.gifts.length;
  return emailLayout({
    preheader: `${givers.slice(0, 4).join(", ")}${givers.length > 4 ? " and more" : ""}.`,
    eyebrow: opts.registryTitle,
    heading: count === 1 ? "1 gift to say thanks for" : `${count} gifts to say thanks for`,
    body: `
      <p>Here's who gave what, so you can thank them.</p>
      ${opts.gifts.map(giftSummaryRow).join("\n")}
      ${emailButton(opts.listUrl, "See your gifts")}`,
    footer: `You're getting this because you manage ${escapeHtml(opts.registryTitle)} on Regibee. ${emailLink(opts.settingsUrl, "Turn off gift emails")}`,
  });
}

/**
 * Sent to the support team when someone reports a profile, a comment, an
 * invitation or a list (src/lib/actions/reports.ts). It says what was
 * reported, why and what it said when it was reported, and never who the
 * reporter is: their account shows on the support page, and a reply goes to
 * them when they were signed in.
 */
export function reportReceivedHtml(opts: {
  /** "a comment", "a profile" and so on. */
  what: string;
  reason: string;
  note: string | null;
  /** The person's name, the list's or event's title, and the comment's words, when there are any. */
  facts: { label: string; value: string }[];
  reportsUrl: string;
  /** The reporter was signed in, so a reply reaches them. */
  canReply: boolean;
}): string {
  const rows = [{ label: "Reason", value: opts.reason }, ...(opts.note ? [{ label: "Note", value: opts.note }] : []), ...opts.facts]
    .map(
      (row) =>
        `<tr><td style="padding:4px 16px 4px 0;vertical-align:top;color:${EMAIL_MUTED};white-space:nowrap;">${escapeHtml(row.label)}</td><td style="padding:4px 0;vertical-align:top;">${multiline(row.value)}</td></tr>`,
    )
    .join("\n");
  return emailLayout({
    preheader: `${opts.reason}${opts.note ? `: ${opts.note.slice(0, 80)}` : ""}`,
    heading: `Someone reported ${opts.what}`,
    body: `
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 20px;">
      ${rows}
      </table>
      ${emailButton(opts.reportsUrl, "See the report")}`,
    footer: opts.canReply
      ? "Reply to this email to write to the person who sent the report."
      : "The person who sent this report wasn't signed in, so there's nobody to reply to.",
  });
}
