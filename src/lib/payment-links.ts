// Links that open a payment app with the amount, and a note where the app
// takes one, already filled in. Owners type their handles freely in registry
// settings, so each builder returns null when it can't tell the handle apart
// from an email or phone number. The guest then copies the handle instead.
//
// Both formats were checked on 2026-11-10:
// - Venmo: https://venmo.com/<user>?txn=pay&amount=74.00&note=<text>
//   redirects to account.venmo.com/payment-link, which says "Sign in to pay
//   <name> $74.00" and shows the note. On phones it opens the Venmo app. Venmo
//   warns payers about links in notes, so a note is plain text only.
// - PayPal.Me: https://paypal.me/<user>/74.00USD fills in $74.00. Without the
//   currency code, PayPal uses the recipient's own currency. PayPal.Me takes
//   no note.
// Zelle has no public link format.

import type { GroupGiftView, GroupGiftViewer } from "./group-gifts";
import type { PaymentMethods } from "./types";

/** Venmo usernames are 5 to 30 letters, digits, hyphens and underscores. */
const VENMO_USERNAME = /^[A-Za-z0-9_-]{5,30}$/;

/** PayPal.Me names are up to 20 letters and digits. */
const PAYPAL_ME_NAME = /^[A-Za-z0-9]{1,20}$/;

/** "@remi-and-max", "remi-and-max" or a venmo.com profile link → "remi-and-max". */
export function venmoUsername(handle: string | undefined): string | null {
  const value = handle?.trim();
  if (!value) return null;
  const fromUrl = value.match(/venmo\.com\/(?:u\/)?([^/?#\s]+)/i);
  const name = (fromUrl ? fromUrl[1] : value).replace(/^@/, "");
  return VENMO_USERNAME.test(name) ? name : null;
}

/** "paypal.me/remiandmax", a paypal.com/paypalme link or a bare name → "remiandmax". Emails → null. */
export function paypalMeName(handle: string | undefined): string | null {
  const value = handle?.trim();
  if (!value) return null;
  const fromUrl = value.match(/paypal\.me\/([^/?#\s]+)/i) ?? value.match(/paypal\.com\/paypalme\/([^/?#\s]+)/i);
  const name = (fromUrl ? fromUrl[1] : value).replace(/^@/, "");
  return PAYPAL_ME_NAME.test(name) ? name : null;
}

function amountParam(amount: number | null | undefined): string | null {
  return amount != null && Number.isFinite(amount) && amount > 0 ? amount.toFixed(2) : null;
}

/** The note a payment carries: plain text, short enough for any app. */
export function paymentNote(itemTitle: string, quantity = 1): string {
  const note = `Gift: ${itemTitle}${quantity > 1 ? ` (×${quantity})` : ""}`;
  return note.length > 80 ? `${note.slice(0, 79)}…` : note;
}

export function venmoPayUrl(opts: {
  handle: string | undefined;
  amount?: number | null;
  note?: string;
}): string | null {
  const user = venmoUsername(opts.handle);
  if (!user) return null;
  const params = new URLSearchParams({ txn: "pay" });
  const amount = amountParam(opts.amount);
  if (amount) params.set("amount", amount);
  if (opts.note) params.set("note", opts.note);
  return `https://venmo.com/${encodeURIComponent(user)}?${params.toString()}`;
}

export function paypalPayUrl(opts: { handle: string | undefined; amount?: number | null }): string | null {
  const name = paypalMeName(opts.handle);
  if (!name) return null;
  const amount = amountParam(opts.amount);
  return amount ? `https://paypal.me/${name}/${amount}USD` : `https://paypal.me/${name}`;
}

/**
 * The amount a gift fund's Pay buttons fill in while the guest is still typing
 * it. Null until it's an amount the fund can take: a guest who sent more than
 * what's left of the goal couldn't save the gift afterwards.
 */
export function fundPayAmount(amount: number | null, remaining: number | null): number | null {
  if (amount == null || !Number.isFinite(amount) || amount < 1) return null;
  return remaining != null && amount > remaining ? null : amount;
}

/**
 * The handle in a group gift's payback note, when the note is only that:
 * "Venmo @uncle-oz", "PayPal oz@example.com", "Zelle 555-010-0199" or a Venmo
 * or PayPal.Me link. People type the note freely, so anything else is null and
 * shows as they wrote it. A bare word needs an @, so "Venmo please" isn't
 * taken for a username.
 */
export function paybackMethods(note: string | null | undefined): PaymentMethods | null {
  const match = note?.trim().match(/^(?:(venmo|paypal|zelle)\s*:?\s+)?(\S.*)$/i);
  if (!match) return null;
  const service = match[1]?.toLowerCase();
  const handle = match[2];
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(handle);
  const isPhone = /^\+?[\d\s().-]+$/.test(handle) && handle.replace(/\D/g, "").length >= 10;

  if (service === "zelle") return isEmail || isPhone ? { zelle: handle } : null;
  if (/\s/.test(handle)) return null;
  if (service !== "paypal" && /^(?:https?:\/\/)?(?:www\.|account\.)?venmo\.com\//i.test(handle)) {
    return venmoUsername(handle) ? { venmo: handle } : null;
  }
  if (service !== "venmo" && /^(?:https?:\/\/)?(?:www\.)?(?:paypal\.me|paypal\.com\/paypalme)\//i.test(handle)) {
    return paypalMeName(handle) ? { paypal: handle } : null;
  }
  if (service === "venmo") return handle.startsWith("@") && venmoUsername(handle) ? { venmo: handle } : null;
  if (service === "paypal") return isEmail || (handle.startsWith("@") && paypalMeName(handle)) ? { paypal: handle } : null;
  return null;
}

/**
 * What a group gift's page offers someone who chipped in and hasn't paid yet:
 * a card to copy the organizer's handle or pay from. Null for anyone else, and
 * when the note isn't only a handle. Null too once the item was taken off the
 * list, since the page then says to check with the organizer before paying.
 */
export function groupGiftPayback(
  view: Pick<GroupGiftView, "paybackNote" | "status"> & { item: Pick<GroupGiftView["item"], "onList"> },
  viewer: Pick<GroupGiftViewer, "role" | "myPledge">,
): PaymentMethods | null {
  if (viewer.role === "organizer" || !viewer.myPledge || viewer.myPledge.paid) return null;
  if (view.status === "ended" || (view.status === "open" && !view.item.onList)) return null;
  return paybackMethods(view.paybackNote);
}
