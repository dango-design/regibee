// The gift exchange's settings, which an event's Settings tab changes one at a
// time. Each row sends only its own field, under the names the event form
// uses, and the rest stay as they were saved.
//
// Server actions, the website's rows and the demo all use this.

import { dateField, text } from "@/lib/event-form-data";
import { exchangeKind, isExchangeKind, type ExchangeKind, type GiftExchange } from "@/lib/events";
import { isAddressAudience, type AddressAudience } from "@/lib/exchange-addresses";

export type ExchangeSettingField =
  | "exchangeEnabled"
  | "exchangeKind"
  | "exchangeBudget"
  | "exchangeDrawBy"
  | "exchangeMailed"
  | "exchangeAddresses"
  | "exchangeFamilyCanDraw";

/** What a row sends: only the fields someone changed. */
export type ExchangeSettings = Partial<Record<ExchangeSettingField, string>>;

/** The saved settings, as the page has them. */
export type SavedExchange = Pick<
  GiftExchange,
  "kind" | "budget" | "draw_by" | "mailed" | "drawn_at" | "address_audience" | "family_can_draw"
>;

export type ExchangeForm =
  | { enabled: false }
  | {
      enabled: true;
      kind: ExchangeKind;
      budget: string | null;
      draw_by: string | null;
      mailed: boolean;
      /** Everyone gives everyone, with mailed gifts: who sees each address. */
      address_audience?: AddressAudience;
      /** A name draw: whether people in one family can draw each other. Missing keeps it. */
      family_can_draw?: boolean;
    };

/**
 * The gift exchange settings a form sent. Null when the form didn't include
 * them, which leaves the exchange as it is.
 */
export function readExchangeForm(formData: FormData): ExchangeForm | null | { error: string } {
  const enabled = formData.get("exchangeEnabled");
  if (enabled === null) return null;
  if (enabled !== "true") return { enabled: false };
  const rawKind = formData.get("exchangeKind");
  const kind: ExchangeKind = isExchangeKind(rawKind) ? rawKind : "draw";
  const drawBy = dateField(formData, "exchangeDrawBy");
  if (drawBy === "invalid") return { error: "The draw date doesn't look right." };
  // Everyone gives everyone has no draw. Either kind can mail its gifts.
  const mailed = formData.get("exchangeMailed") === "true";
  const rawAudience = formData.get("exchangeAddresses");
  const familyCanDraw = formData.get("exchangeFamilyCanDraw");
  return {
    enabled: true,
    kind,
    budget: text(formData, "exchangeBudget", 40),
    draw_by: kind === "draw" ? drawBy : null,
    mailed,
    ...(kind === "everyone" && mailed && isAddressAudience(rawAudience) ? { address_audience: rawAudience } : {}),
    // Older app builds don't send it, which keeps what's saved.
    ...(familyCanDraw !== null ? { family_can_draw: familyCanDraw === "true" } : {}),
  };
}

/**
 * The exchange with the fields someone changed, and the rest as saved. Turning
 * one on with no kind starts with drawing names. Null when nothing was sent.
 */
export function readExchangeSettings(
  formData: FormData,
  saved: SavedExchange | null,
): ExchangeForm | null | { error: string } {
  const sent = [...formData.keys()].some((name) => name.startsWith("exchange"));
  if (!sent) return null;
  const whole = new FormData();
  whole.set("exchangeEnabled", String(saved !== null));
  if (saved) {
    whole.set("exchangeKind", exchangeKind(saved));
    whole.set("exchangeBudget", saved.budget ?? "");
    whole.set("exchangeDrawBy", saved.draw_by ?? "");
    whole.set("exchangeMailed", String(saved.mailed));
    if (saved.address_audience) whole.set("exchangeAddresses", saved.address_audience);
  }
  for (const [name, value] of formData.entries()) whole.set(name, value);
  return readExchangeForm(whole);
}
