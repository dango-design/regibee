// Who sees a guest's shipping address in an everyone-gives-everyone exchange
// whose gifts are mailed (#153). The host picks one of two rules, saved in
// gift_exchanges.address_audience:
// - guests: every guest taking part in the exchange sees every address.
// - givers: a guest sees someone's address only after reserving a gift from
//   that person's list.
// In a name draw, only the person who draws a guest sees their address. That
// rule lives with the draw, not here.
//
// The website and the phone app share this file, so it has no imports.

export type AddressAudience = "guests" | "givers";

export const ADDRESS_AUDIENCES: { value: AddressAudience; label: string; hint: string }[] = [
  {
    value: "guests",
    label: "Everyone taking part",
    hint: "Every guest in the exchange sees each address.",
  },
  {
    value: "givers",
    label: "Only people who reserve a gift",
    hint: "An address shows once someone reserves a gift from that person's list.",
  },
];

export function isAddressAudience(value: unknown): value is AddressAudience {
  return value === "guests" || value === "givers";
}

/** The host's choice, or every guest when nothing was saved. */
export function addressAudience(exchange: { address_audience?: string | null } | null | undefined): AddressAudience {
  return isAddressAudience(exchange?.address_audience) ? exchange.address_audience : "guests";
}

/** The line under the address field on the RSVP form: who will see it. */
export function addressFieldHint(audience: AddressAudience): string {
  return audience === "givers"
    ? "Only people who reserve a gift from your list see it."
    : "Everyone in the exchange sees it.";
}

/** How the host's event page sums up the choice. */
export function addressSummary(audience: AddressAudience): string {
  return audience === "givers" ? "Only givers see addresses" : "Guests see addresses";
}

/**
 * Whether the person looking at the invitation may see one guest's address.
 * `viewerInExchange` is true only for a guest on their own link who is taking
 * part. Hosts who aren't guests, guests who said no, and anyone else see none.
 * `gaveToThem` is true when the viewer has a live reservation on one of that
 * guest's lists.
 */
export function seesGuestAddress({
  audience,
  isYou,
  viewerInExchange,
  gaveToThem,
}: {
  audience: AddressAudience;
  isYou: boolean;
  viewerInExchange: boolean;
  gaveToThem: boolean;
}): boolean {
  if (isYou) return true;
  if (!viewerInExchange) return false;
  return audience === "guests" || gaveToThem;
}
