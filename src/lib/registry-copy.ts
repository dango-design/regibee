// What each kind of registry calls things. The mobile app uses this file too,
// through its @shared/* path, so it imports only src/lib/occasions.ts, which
// has no imports.
import { LIST_OCCASION_OPTIONS, type ListOccasion } from "./occasions.ts";

type RegistryType = "baby" | "personal";
type PersonalEventType = ListOccasion;
interface Registry {
  registry_type: RegistryType | null;
  event_type: PersonalEventType | null;
  honoree_names: string | null;
  parent_names: string | null;
}

export interface RegistryCopy {
  registryNoun: string;
  registryNounPlural: string;
  eventDateLabel: string;
  honoreeLabel: string;
  honoreePlaceholder: string;
  titlePlaceholder: string;
  /** The tag guests see on an item a manager bought. */
  selfPurchasedLabel: string;
  /** The menu item and add-item checkbox that mark an item as bought by a manager. */
  selfPurchaseButton: string;
  /** The edit dialog's toggle for an item a manager bought. */
  selfPurchasedToggle: string;
  /** The tag managers see on an item they bought, until guests cover it. */
  selfPurchasedOwnerTag: string;
  /** What the toggle means, after "<toggle> means ". */
  selfPurchasedMeans: string;
  /** What guests can do with an item a manager bought, in the edit dialog. */
  selfPurchasedGuests: string;
  /** The managers' progress bar key for items they bought: "2 bought early". */
  selfPurchasedProgress: string;
  /** The first sentence of the guest's gift dialog for an item a manager bought. */
  coverItemFlavor: (honoree: string) => string;
  /** The second sentence: how the guest gives it. */
  coverItemAction: string;
  emailFooterLine: string;
  checklistAvailable: boolean;
}

const BABY: RegistryCopy = {
  registryNoun: "baby registry",
  registryNounPlural: "baby registries",
  eventDateLabel: "Due date",
  honoreeLabel: "Parent names",
  honoreePlaceholder: 'e.g., "Denise & Brian"',
  titlePlaceholder: "The Smith Family Baby Registry",
  // A baby registry's parents often buy something before the shower, when
  // they find a deal or the one they want. Guests can still give it by
  // covering the cost, and the words make that feel like a normal gift.
  selfPurchasedLabel: "Bought early for baby",
  selfPurchaseButton: "Mark as bought early",
  selfPurchasedToggle: "Bought early",
  selfPurchasedOwnerTag: "Bought early",
  selfPurchasedMeans: "you already got it",
  selfPurchasedGuests: "Guests can still gift it by covering the cost.",
  selfPurchasedProgress: "bought early",
  coverItemFlavor: (honoree) =>
    `${honoree} already ordered this one for baby, so there's no need to buy at a store.`,
  coverItemAction: "Gift it by covering the cost directly to them.",
  emailFooterLine:
    "You're receiving this because someone interacted with your baby registry.",
  checklistAvailable: true,
};

const PERSONAL_DEFAULTS: RegistryCopy = {
  registryNoun: "registry",
  registryNounPlural: "registries",
  eventDateLabel: "Event date",
  honoreeLabel: "Who it's for",
  honoreePlaceholder: 'e.g., "Maya", or "Alex & Sam"',
  titlePlaceholder: "Alex's Wishlist",
  selfPurchasedLabel: "Already bought",
  selfPurchaseButton: "Mark as already bought",
  selfPurchasedToggle: "Already bought",
  selfPurchasedOwnerTag: "Purchased by you",
  selfPurchasedMeans: "you bought it already",
  selfPurchasedGuests: "Guests can pay you back instead.",
  selfPurchasedProgress: "bought by you",
  coverItemFlavor: (honoree) =>
    `${honoree} already ordered this one, so there's no need to buy at a store.`,
  coverItemAction: "Gift it by covering the cost directly to them.",
  emailFooterLine:
    "You're receiving this because someone interacted with your registry.",
  checklistAvailable: false,
};

// Every wishlist uses the same words, whatever occasion it was made for. The
// occasion only suggests a title while the list is being made. A wedding
// registry has its own words.
const PERSONAL_OVERRIDES: Record<PersonalEventType, Partial<RegistryCopy>> = {
  birthday: { titlePlaceholder: "Alex's 30th Birthday" },
  christmas: { titlePlaceholder: "The Chen Family Christmas" },
  wedding: {
    eventDateLabel: "Wedding date",
    honoreeLabel: "Couple",
    honoreePlaceholder: 'e.g., "Alex & Sam"',
    titlePlaceholder: "Alex & Sam's Wedding Registry",
    registryNoun: "wedding registry",
  },
  housewarming: { titlePlaceholder: "Our New Home" },
  graduation: { titlePlaceholder: "Alex's Graduation" },
  other: {},
};

export function copyFor(input: {
  registryType: RegistryType | null | undefined;
  eventType?: PersonalEventType | null;
}): RegistryCopy {
  const type = input.registryType ?? "baby";
  if (type === "baby") return BABY;
  const base = PERSONAL_DEFAULTS;
  const override = input.eventType ? PERSONAL_OVERRIDES[input.eventType] : null;
  return override ? { ...base, ...override } : base;
}

export function copyForRegistry(
  registry: Pick<Registry, "registry_type" | "event_type"> | null | undefined,
): RegistryCopy {
  return copyFor({
    registryType: registry?.registry_type ?? "baby",
    eventType: registry?.event_type ?? null,
  });
}

/**
 * What guests' dialogs and emails call a list's owner when the list has no
 * name for them. It starts a sentence. Use midSentence() anywhere else.
 */
export const LIST_OWNER = "The list's owner";

/** A name from honoreeDisplayName, for the middle of a sentence. */
export function midSentence(name: string): string {
  return name === LIST_OWNER ? "the list's owner" : name;
}

export function honoreeDisplayName(
  registry:
    | Pick<Registry, "honoree_names" | "parent_names">
    | null
    | undefined,
  fallback = LIST_OWNER,
): string {
  return (
    registry?.honoree_names?.trim() ||
    registry?.parent_names?.trim() ||
    fallback
  );
}

/**
 * Whether a list's "Who it's for" starts as its owner's own name: a wishlist
 * the owner keeps for themselves. Not a baby registry ("Parent names"), a
 * wedding registry ("Couple") or a list managed for someone else
 * (`for_child`), where the owner's name alone would be wrong.
 */
export function namesItsOwner(
  registry: { registry_type?: string | null; event_type?: string | null; settings?: unknown } | null | undefined,
): boolean {
  if (!registry || registry.registry_type !== "personal" || registry.event_type === "wedding") return false;
  const settings = registry.settings as { for_child?: unknown } | null | undefined;
  return settings?.for_child !== true;
}

/**
 * The name a wishlist starts with for "Who it's for": the first word of the
 * owner's account name, so "Maya Lin" gives "Maya". The owner can type their
 * whole name instead.
 */
export function ownersListName(accountName: string | null | undefined): string | null {
  return accountName?.trim().split(/\s+/)[0] || null;
}

// Words that mean the person typing, not a name: "me", "Myself!", "just me".
const SELF_WORDS = new Set([
  "me",
  "myself",
  "i",
  "mine",
  "self",
  "my self",
  "just me",
  "me myself",
  "me myself and i",
  "me myself i",
  "yours truly",
  "the owner",
  "owner",
  "my list",
  "my wishlist",
  "moi",
]);

/** Whether what was typed for "Who it's for" means the person typing, like "me". */
export function meansSelf(typed: string): boolean {
  const words = typed
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return SELF_WORDS.has(words);
}

/**
 * What the website and the app say when an owner types "me" for who their
 * wishlist is for: guests read this name, so it should be the owner's name.
 */
export const SELF_NAME_WORDS = {
  title: "We'll use your name",
  body: (name: string) =>
    `Guests see this name when they give you a gift, like "${name} won't see your gift." So we'll put your name here.`,
  confirm: (name: string) => `Use "${name}"`,
  cancel: "Go back",
  /** When the account has no name to use. */
  noName: "Guests see this name, so type your name.",
};

/**
 * Whose gift profile a list shows, to follow "About". On a list managed for
 * someone else (`for_child`) the sizes and likes are that person's, so a list
 * with no name for them never uses the owner's.
 */
export function giftProfileNameFor(
  registry: Pick<Registry, "honoree_names" | "parent_names"> & { registry_type?: string | null; settings?: unknown },
  ownerName: string | null | undefined,
): string {
  const settings = registry.settings as { for_child?: unknown } | null | undefined;
  const forSomeoneElse = registry.registry_type === "personal" && settings?.for_child === true;
  return honoreeDisplayName(registry, forSomeoneElse ? "the person this list is for" : (ownerName ?? "this list's owner"));
}

/** The registry form's occasion menu, from src/lib/occasions.ts. */
export const PERSONAL_EVENT_TYPE_OPTIONS: Array<{
  value: PersonalEventType;
  label: string;
}> = LIST_OCCASION_OPTIONS;

/**
 * The occasions a new registry offers, in order, on the website's form and
 * the app's new registry screen: the six occasions, then none, which is the
 * default.
 */
export const REGISTRY_OCCASION_CHOICES: Array<{
  value: PersonalEventType | null;
  label: string;
}> = [...PERSONAL_EVENT_TYPE_OPTIONS, { value: null, label: "No specific occasion" }];
