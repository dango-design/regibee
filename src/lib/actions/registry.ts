"use server";

import { linkToSave } from "@/lib/clean-link";
import { blockedWordsError, blockedWordsErrorUnlessSaved } from "@/lib/content-filter";
import { refusedNewPhotoError, refusedPhotoError } from "@/lib/photo-filter-server";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { RedirectType, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import {
  notifyCashFundContribution,
  notifyNewSuggestion,
  sendManagerInvite,
  confirmCashFundContribution,
  getRegistryInfoForBuyer,
} from "@/lib/email";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAccount } from "@/lib/require-account";
import { noEmailsMessage, reserveEmails, settleEmails, takenAllowance, visitorEmailAllowance } from "@/lib/email-budget";
import { accountName, generateRegistrySlug, insertRegistry } from "@/lib/registry-create";
import { namesItsOwner, ownersListName } from "@/lib/registry-copy";
import { canKeepOldLinks, renameListLink, updateWishlistLinks } from "@/lib/list-links";
import { HEADER_SETTING, headerChoice, mergeHeaderChoice, parseHeaderChoice } from "@/lib/list-headers";
import { DESIGN_SETTING, designWithHeader, headerFromDesign, listDesign, readListDesign, storeListDesign } from "@/lib/list-design";
import {
  DEFAULT_LIST_VISIBILITY,
  parseListVisibility,
  parseProfileAudience,
  profileAudience,
  sharingColumns,
  type ListVisibility,
  type ProfileAudience,
} from "@/lib/list-access";
import { photoAskFor } from "@/lib/photo-ask-server";
import { registryPhotoUrlPrefix } from "@/lib/registry-photos";
import { buildBuyerRegistryUrl } from "@/lib/buyer-link";
import {
  getStore,
  isLinkForStore,
  isStoreId,
  MAX_RETAILER_REGISTRIES,
  parseHiddenPlainLinkItems,
  type RetailerRegistry,
} from "@/lib/retailers";
import { giftShownToManager } from "@/lib/gift-shown-server";
import { loadGiftSight } from "@/lib/gift-sight-server";
import { isUuid } from "@/lib/extension";
import { gtinChange, normalizeGtin } from "@/lib/gtin";
import { giftArtColumn } from "@/lib/gift-art";
import { listsForItems } from "@/lib/list-items";
import { fiveDigitZip } from "@/lib/list-setup";
import { getEstimatedTax, isKnownZip } from "@/lib/tax";
import { checklistEntryNamed, parseChecklistEntry } from "@/lib/checklist-matching";
import type { RegistryDeletionSummary } from "@/lib/delete-confirmation";
import { summarizeRegistryDeletion } from "@/lib/registry-deletion-server";
import { addListCategory } from "@/lib/list-categories";
import { removeItemFromList, revalidateLists } from "@/lib/item-placements";
import { giftsOnItems, sendGiftRemovedEmails } from "@/lib/gift-reservations-server";
import { parseStorePerksState, storePerksSettings } from "@/lib/store-perks";
import { MY_GIFTS_COOKIE, MY_GIFTS_COOKIE_OPTIONS, withFundGift, withGift } from "@/lib/my-gifts-cookie";
import { readEventGuestCookie } from "@/lib/event-guest-cookie";
import {
  eventGuestFromEmail,
  eventGuestFromToken,
  eventIncludesRegistry,
} from "@/lib/events-server";
import { holdEventsFor } from "@/lib/event-holds-server";
import {
  canBeCovered,
  canEditGift,
  checkGiftEdit,
  checkRecordedGift,
  FUNDS_POSITION_SETTING,
  GIFT_HOLD_SETTING,
  giftVisibility,
  isGiftHoldChoice,
  isOpenReservation,
  leftToMarkGifted,
  mostForGift,
  SECRET_GIVER_NAME,
  settingsWithVisibility,
  type FundsPosition,
  type GiftEditInput,
  type RecordedGiftInput,
} from "@/lib/gifts";
import {
  giftHoldHoursFor,
  giftListId,
  recordGiftList,
  releaseExpiredOnItem,
  sendCoverGiftEmails,
  sendGiftConfirmedEmails,
  sendReservationEmail,
  sendReservationEndedEmails,
  reservationToCancel,
  sendReservationCancelledEmail,
  takeGiftConfirmation,
} from "@/lib/gift-reservations-server";
import crypto from "crypto";
import { storeDomain, track } from "@/lib/analytics-server";
import { itemOrigin } from "@/lib/item-source";

async function addToMyGiftsCookie(
  key: "items" | "funds",
  id: string,
  value: string | number
) {
  const cookieStore = await cookies();
  const raw = cookieStore.get(MY_GIFTS_COOKIE)?.value;
  cookieStore.set(MY_GIFTS_COOKIE, withGift(raw, key, id, value), MY_GIFTS_COOKIE_OPTIONS);
}

/**
 * From the phone app, which has no event guest cookie: the invitation the
 * guest came from, as the `eventSlug` and `guestToken` form fields. Null when
 * either is missing, so the cookie is read instead (recordEventGuestOnGift).
 */
function eventLinkFromForm(formData: FormData): { eventSlug: string; token: string } | null {
  const eventSlug = String(formData.get("eventSlug") ?? "").trim();
  const token = String(formData.get("guestToken") ?? "").trim();
  return eventSlug && token ? { eventSlug, token } : null;
}

/**
 * Records which event guest gave a gift, when the guest came from a gift link
 * on their invitation (the event guest cookie, src/lib/event-guest-cookie.ts).
 *
 * - On the list of the person the guest drew in a gift exchange, the gift is
 *   a Secret Santa's: hide_giver is set, so the list's owners see "Secret
 *   Santa" instead of the giver's name and email.
 * - On another list the guest's event links, or another guest's wishlist
 *   when everyone gives everyone, only the event guest is saved. The other
 *   guests then see who reserved it (src/app/r/[slug]/page.tsx).
 * - Anywhere else, nothing changes.
 *
 * A guest who opened the list from its plain link is matched by the email
 * they gave (`buyerEmail`), but only for an everyone-gives-everyone event
 * (eventGuestFromEmail).
 *
 * The phone app has no cookie. It sends the event's slug and the guest's
 * RSVP token instead (`link`), which are checked the same way the gift link
 * route checks them.
 *
 * Call it once the purchase exists and before any owner emails go out, since
 * those read hide_giver. Returns whether the giver is hidden. A failure is
 * logged and never fails the gift.
 */
async function recordEventGuestOnGift(
  purchaseId: string,
  target: { itemId: string } | { fundId: string },
  link: { eventSlug: string; token: string } | null = null,
  buyerEmail: string | null = null,
): Promise<{ hideGiver: boolean }> {
  try {
    const cookieGuest = link ? null : await readEventGuestCookie();
    if (!link && !cookieGuest && !buyerEmail) return { hideGiver: false };

    // An item can be on several of its owner's lists (src/lib/list-items.ts),
    // so a gift through any of them counts for each.
    let registryIds: string[];
    if ("itemId" in target) {
      registryIds = (await listsForItems([target.itemId])).get(target.itemId) ?? [];
    } else {
      const { data: fund } = await supabaseAdmin.from("cash_funds").select("registry_id").eq("id", target.fundId).single();
      registryIds = fund?.registry_id ? [fund.registry_id as string] : [];
    }
    if (registryIds.length === 0) return { hideGiver: false };

    let guest = link ? await eventGuestFromToken(link.eventSlug, link.token, registryIds) : cookieGuest;
    if (guest && (!isUuid(guest.eventId) || !isUuid(guest.guestId))) guest = null;

    const hideGiver = Boolean(guest?.santa?.registryId && registryIds.includes(guest.santa.registryId));
    if (!hideGiver) {
      if (guest && !(await eventIncludesRegistry(guest.eventId, registryIds))) guest = null;
      if (!guest && buyerEmail) {
        guest = await eventGuestFromEmail(registryIds, buyerEmail);
        if (guest && !(await eventIncludesRegistry(guest.eventId, registryIds))) guest = null;
      }
    }
    if (!guest) return { hideGiver: false };

    if (hideGiver) {
      // The list's owners can read their purchases with the anon key, so the
      // row itself says "Secret Santa". The real name and email move to a
      // table only the server reads, for the giver's own emails.
      const { data: real } = await supabaseAdmin
        .from("purchases")
        .select("buyer_name, buyer_email")
        .eq("id", purchaseId)
        .single();
      const { error: saveError } = await supabaseAdmin.from("secret_givers").upsert({
        purchase_id: purchaseId,
        buyer_name: real?.buyer_name ?? guest.name,
        buyer_email: real?.buyer_email ?? guest.email,
      });
      if (saveError) {
        console.error("[gifts] Failed to save a Secret Santa's details:", saveError);
        // Keep the name on the gift rather than lose who gave it. The pages
        // and emails still show "Secret Santa", because hide_giver is set.
        await supabaseAdmin.from("purchases").update({ event_guest_id: guest.guestId, hide_giver: true }).eq("id", purchaseId);
        return { hideGiver };
      }
    }
    const { error } = await supabaseAdmin
      .from("purchases")
      .update(
        hideGiver
          ? { event_guest_id: guest.guestId, hide_giver: true, buyer_name: SECRET_GIVER_NAME, buyer_email: null }
          : { event_guest_id: guest.guestId },
      )
      .eq("id", purchaseId);
    if (error) console.error("[gifts] Failed to record the event guest on a gift:", error);
    // Even if saving failed, report the Secret Santa, so an email sent from
    // here doesn't name them.
    return { hideGiver };
  } catch (err) {
    console.error("[gifts] Failed to record the event guest on a gift:", err);
    return { hideGiver: false };
  }
}

/**
 * Whether the visitor came from a gift exchange in which they drew this
 * list's owner: from the event guest cookie on the website, or the event and
 * RSVP token the phone app sends (`link`). A failure counts as no.
 */
async function isSecretSantaFor(registryId: string, link: { eventSlug: string; token: string } | null): Promise<boolean> {
  try {
    const guest = link ? await eventGuestFromToken(link.eventSlug, link.token, [registryId]) : await readEventGuestCookie();
    return guest?.santa?.registryId === registryId;
  } catch (err) {
    console.error("[suggestions] Failed to read the event guest:", err);
    return false;
  }
}

async function requireManager(registryId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { user: null, role: null, error: "Not authenticated" } as const;
  }

  // Try registry_managers table first
  const { data: manager, error: managerError } = await supabaseAdmin
    .from("registry_managers")
    .select("role")
    .eq("registry_id", registryId)
    .eq("user_id", user.id)
    .single();

  if (manager) {
    return { user, role: manager.role as "owner" | "manager", error: null } as const;
  }

  // Fall back to owner_id check if table doesn't exist or no record found
  const { data: registry } = await supabaseAdmin
    .from("registries")
    .select("owner_id")
    .eq("id", registryId)
    .single();

  if (registry?.owner_id === user.id) {
    return { user, role: "owner" as const, error: null } as const;
  }

  return { user, role: null, error: "Not authorized" } as const;
}

const VALID_REGISTRY_TYPES = ["baby", "personal"] as const;
const VALID_EVENT_TYPES = [
  "birthday",
  "christmas",
  "wedding",
  "housewarming",
  "graduation",
  "other",
] as const;

export async function createRegistry(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const title = formData.get("title") as string;
  const eventDate = formData.get("eventDate") as string;
  const description = formData.get("description") as string;
  const visibility = parseListVisibility(formData.get("visibility")) ?? DEFAULT_LIST_VISIBILITY;
  // Private lists can't be on a profile. Older versions of the phone app
  // only send listedOnProfile, which shows the list to whoever a list like it
  // showed to before the owner could choose.
  const listedOnProfile = visibility !== "private" && formData.get("listedOnProfile") === "true";
  const profileAudience = parseProfileAudience(formData.get("profileAudience"));
  const zipCode = formData.get("zipCode") as string;
  const taxEnabled = formData.get("taxEnabled") === "true";
  const venmo = formData.get("venmo") as string;
  const paypal = formData.get("paypal") as string;
  const zelle = formData.get("zelle") as string;
  const refusedWord = blockedWordsError([title, description]);
  if (refusedWord) return { error: refusedWord };

  const rawRegistryType = (formData.get("registryType") as string) || "baby";
  const registryType = (VALID_REGISTRY_TYPES as readonly string[]).includes(
    rawRegistryType,
  )
    ? (rawRegistryType as (typeof VALID_REGISTRY_TYPES)[number])
    : "baby";

  const rawEventType = formData.get("eventType") as string | null;
  const eventType =
    registryType === "personal" &&
    rawEventType &&
    (VALID_EVENT_TYPES as readonly string[]).includes(rawEventType)
      ? (rawEventType as (typeof VALID_EVENT_TYPES)[number])
      : null;

  const settings: Record<string, unknown> = {};
  if (zipCode) settings.zip_code = zipCode;
  settings.tax_enabled = taxEnabled;
  const paymentMethods: Record<string, string> = {};
  if (venmo) paymentMethods.venmo = venmo;
  if (paypal) paymentMethods.paypal = paypal;
  if (zelle) paymentMethods.zelle = zelle;
  if (Object.keys(paymentMethods).length > 0) settings.payment_methods = paymentMethods;

  // Baby registries get the curated 10-category seed; personal registries
  // start empty and the owner adds categories as they go.
  const registry = await insertRegistry(supabase, {
    ownerId: user.id,
    title,
    registryType,
    eventType,
    eventDate,
    description,
    visibility,
    listedOnProfile,
    profileAudience,
    settings,
  });
  if ("error" in registry) {
    return { error: registry.error };
  }

  track("list_created", { userId: user.id }, { occasion: eventType ?? registryType, access: visibility });
  // Replace, not push: the form asks before someone leaves it, which adds an
  // extra history entry for the page (useUnsavedChangesWarning). Replacing it
  // keeps Back from the new list going to the form once, not twice.
  redirect(`/dashboard/registry/${registry.id}`, RedirectType.replace);
}

/**
 * The name to save for who a list is for. Left empty on a wishlist the owner
 * keeps for themselves, it goes back to the owner's first name (namesItsOwner,
 * ownersListName).
 */
async function honoreeToSave(registryId: string, typed: string): Promise<string | null> {
  const names = typed.trim();
  if (names) return names;
  const { data: registry } = await supabaseAdmin
    .from("registries")
    .select("owner_id, registry_type, event_type, settings")
    .eq("id", registryId)
    .maybeSingle();
  if (!registry || !namesItsOwner(registry)) return null;
  return ownersListName(await accountName(supabaseAdmin, registry.owner_id as string));
}

/** A list's saved title and description, to let them through when they haven't changed. */
async function savedListWords(registryId: string): Promise<(string | null)[]> {
  const { data } = await supabaseAdmin.from("registries").select("title, description").eq("id", registryId).maybeSingle();
  return [(data?.title as string | null) ?? null, (data?.description as string | null) ?? null];
}

export async function updateRegistry(registryId: string, formData: FormData) {
  const { user, role, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const supabase = await createClient();
  const title = formData.get("title") as string;
  // honoreeNames is the new neutral field; parentNames is kept as an alias
  // for the baby settings form until that UI is migrated.
  const honoreeNamesRaw =
    (formData.get("honoreeNames") as string | null) ??
    (formData.get("parentNames") as string | null) ??
    "";
  const honoreeNames = await honoreeToSave(registryId, honoreeNamesRaw);
  const eventDate = formData.get("eventDate") as string;
  const description = formData.get("description") as string;
  const visibility = parseListVisibility(formData.get("visibility"));
  if (!visibility) return { error: "Choose who can open this list." };
  const refusedWord = await blockedWordsErrorUnlessSaved([title, description], () => savedListWords(registryId));
  if (refusedWord) return { error: refusedWord };

  // Who can open it and who sees it on the profile follow sharingColumns'
  // rules, which the Share panel's updateListSharing uses too. Older versions
  // of the phone app only send listedOnProfile.
  const listedField = formData.get("listedOnProfile");
  const sharing = sharingColumns({
    visibility,
    isOwner: role === "owner",
    audience: parseProfileAudience(formData.get("profileAudience")),
    listedOnProfile: listedField === null ? null : listedField === "true",
  });

  const { error } = await supabase
    .from("registries")
    .update({
      title,
      honoree_names: honoreeNames || null,
      parent_names: honoreeNames || null,
      event_date: eventDate || null,
      description: description || null,
      ...sharing,
    })
    .eq("id", registryId);

  if (error) {
    return { error: error.message };
  }

  await renameListLink(registryId);
  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

/**
 * Saves a list's details from its Settings page, on the website and in the
 * phone app: the title, who it's for, the welcome message and the date. Only
 * the fields sent change, so the date can save on its own when it's picked
 * while the text fields keep their own Save. Who can open the list is saved
 * apart, by updateListSharing. Any manager can change these. A new title
 * changes the list's link too, and the old one redirects
 * (src/lib/list-links.ts), so saving a title returns the link's slug.
 */
export async function updateListDetails(
  registryId: string,
  changes: { title?: string; honoreeNames?: string; description?: string; eventDate?: string | null },
): Promise<{ error: string } | { error: null; slug?: string; honorees?: string | null }> {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const columns: Record<string, string | null> = {};
  if (typeof changes.title === "string") {
    const title = changes.title.trim();
    if (!title) return { error: "Give your list a name." };
    columns.title = title;
  }
  if (typeof changes.honoreeNames === "string") {
    const names = await honoreeToSave(registryId, changes.honoreeNames);
    columns.honoree_names = names;
    columns.parent_names = names;
  }
  if (typeof changes.description === "string") columns.description = changes.description.trim() || null;
  const refusedWord = await blockedWordsErrorUnlessSaved([columns.title, columns.description], () =>
    savedListWords(registryId),
  );
  if (refusedWord) return { error: refusedWord };
  if (changes.eventDate !== undefined) {
    const date = changes.eventDate || null;
    if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "That isn't a date." };
    columns.event_date = date;
  }
  if (Object.keys(columns).length === 0) return { error: null };

  const supabase = await createClient();
  const { error } = await supabase.from("registries").update(columns).eq("id", registryId);
  if (error) {
    console.error("[registry] Failed to save details:", error);
    return { error: "We couldn't save that. Try again." };
  }
  const slug = columns.title ? await renameListLink(registryId) : null;

  revalidatePath(`/dashboard/registry/${registryId}`, "layout");
  revalidatePath("/dashboard");
  return {
    error: null,
    ...(slug ? { slug } : {}),
    // The name as saved: a cleared one may have gone back to the owner's.
    ...("honoree_names" in columns ? { honorees: columns.honoree_names } : {}),
  };
}

/**
 * Saves who can open a list, and who sees it on the owner's profile, from the
 * Share panel on the list's page. Same rules as the Settings page
 * (sharingColumns). Any manager can change who can open it; only the owner's
 * profile choice is saved. Returns what was saved, since the profile choice
 * can be clamped.
 */
export async function updateListSharing(
  registryId: string,
  change: { visibility: ListVisibility; profileAudience?: ProfileAudience | null },
): Promise<{ error: string } | { error: null; visibility: ListVisibility; audience: ProfileAudience }> {
  const { user, role, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const visibility = parseListVisibility(change.visibility);
  if (!visibility) return { error: "Choose who can open this list." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("registries")
    .update(
      sharingColumns({
        visibility,
        isOwner: role === "owner",
        audience: parseProfileAudience(change.profileAudience),
      }),
    )
    .eq("id", registryId)
    .select("is_public, is_private, listed_on_profile, profile_audience")
    .single();
  if (error || !data) {
    console.error("[registry] Failed to save sharing:", error);
    return { error: "We couldn't save that. Try again." };
  }

  revalidatePath(`/dashboard/registry/${registryId}`, "layout");
  revalidatePath("/dashboard");
  return { error: null, visibility, audience: profileAudience(data) };
}

/**
 * Gives a list a new share link. The old one stops opening the list, for
 * everyone who has it. Guests' gift emails still lead to their gifts
 * (src/lib/list-links.ts). Any manager can do it, like the other sharing
 * settings.
 */
export async function replaceRegistryLink(
  registryId: string,
): Promise<{ slug: string } | { error: string }> {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  // Without the old links table, guests' gift emails would stop working.
  if (!(await canKeepOldLinks())) {
    return { error: "Getting a new link isn't ready yet. Try again later." };
  }

  const { data: registry } = await supabaseAdmin
    .from("registries")
    .select("title")
    .eq("id", registryId)
    .single();
  if (!registry) return { error: "We couldn't find this list." };

  // The service role, because the database only lets the server change a
  // link. It records the old one in the same update.
  const slug = generateRegistrySlug(registry.title);
  const { error } = await supabaseAdmin.from("registries").update({ slug }).eq("id", registryId);
  if (error) {
    console.error("[registry] Failed to replace a list's link:", error);
    return { error: "We couldn't make a new link. Try again." };
  }

  await updateWishlistLinks(registryId, slug);

  revalidatePath(`/dashboard/registry/${registryId}`, "layout");
  revalidatePath("/dashboard");
  return { slug };
}

export async function deleteRegistry(registryId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Items on another of the owner's lists move there with their gifts. The
  // rest are deleted with their gifts, so those guests are told. Read them
  // first, since the delete takes them.
  const { data: owned } = await supabaseAdmin
    .from("registries")
    .select("id")
    .eq("id", registryId)
    .eq("owner_id", user.id)
    .maybeSingle();
  let gifts: Awaited<ReturnType<typeof giftsOnItems>> = [];
  if (owned) {
    const { data: homeItems } = await supabaseAdmin.from("registry_items").select("id").eq("registry_id", registryId);
    const ids = (homeItems ?? []).map((i) => i.id as string);
    const placed = await listsForItems(ids);
    gifts = await giftsOnItems(ids.filter((id) => (placed.get(id) ?? []).length <= 1));
  }

  const { error } = await supabase
    .from("registries")
    .delete()
    .eq("id", registryId)
    .eq("owner_id", user.id);

  if (error) {
    return { error: error.message };
  }
  if (gifts.length > 0) after(() => sendGiftRemovedEmails(gifts, { listGone: true }));

  redirect("/dashboard");
}

/**
 * What deleting the registry would do, for the confirmation before it. Only
 * the owner can delete a registry, so only the owner can ask.
 */
export async function getRegistryDeletionSummary(
  registryId: string,
): Promise<{ summary: RegistryDeletionSummary } | { error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };
  if (!isUuid(registryId)) return { error: "Registry not found" };

  const { data: registry } = await supabaseAdmin
    .from("registries")
    .select("id")
    .eq("id", registryId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!registry) return { error: "Registry not found" };

  try {
    return { summary: await summarizeRegistryDeletion(registryId) };
  } catch (error) {
    console.error(error);
    return { error: "We couldn't check this registry. Try again." };
  }
}

export async function addRegistryItem(registryId: string, formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const title = formData.get("title") as string;
  const categoryId = formData.get("categoryId") as string;
  const externalUrl = formData.get("externalUrl") as string;
  const imageUrl = formData.get("imageUrl") as string;
  const price = formData.get("price") as string;
  const quantityNeeded = formData.get("quantityNeeded") as string;
  const isEssential = formData.get("isEssential") === "true";
  const isParentPurchased = formData.get("isParentPurchased") === "true";
  const isOpenToUsed = formData.get("isOpenToUsed") === "true";
  const minimumCondition = formData.get("minimumCondition") as string;
  const notes = formData.get("notes") as string;
  // The product's barcode number, when the dialog read one from this link.
  const gtin = normalizeGtin(formData.get("gtin"));
  const qty = quantityNeeded ? parseInt(quantityNeeded) : 1;
  // Sent when the item comes from the baby checklist, so it counts for that entry.
  const checklistEntry = parseChecklistEntry(formData.get("checklistEntry"), "item");

  const refused = blockedWordsError([title, notes]) ?? (await refusedPhotoError(imageUrl, { item: true }));
  if (refused) return { error: refused };

  const { data: added, error } = await supabase.from("registry_items").insert({
    registry_id: registryId,
    category_id: categoryId || null,
    title,
    external_url: linkToSave(externalUrl),
    image_url: imageUrl || null,
    price: price ? parseFloat(price) : null,
    quantity_needed: qty,
    quantity_fulfilled: isParentPurchased ? qty : 0,
    is_essential: isEssential,
    is_parent_purchased: isParentPurchased,
    is_open_to_used: isOpenToUsed,
    minimum_condition: isOpenToUsed ? minimumCondition || null : null,
    notes: notes || null,
    ...(gtin ? { gtin } : {}),
    ...(checklistEntry !== undefined ? { checklist_entry: checklistEntry } : {}),
    // The picture picked for it when it has no photo. Without a pick, it's guessed when shown.
    ...giftArtColumn(formData.get("giftArt") || null),
  }).select("id").single();

  if (error) {
    return { error: error.message };
  }

  track(
    "item_added",
    { userId: user.id },
    {
      store: storeDomain(externalUrl),
      has_photo: Boolean(imageUrl),
      has_price: Boolean(price),
      count: 1,
      ...itemOrigin({ title, url: externalUrl, entry: checklistEntry }),
    },
  );
  revalidatePath(`/dashboard/registry/${registryId}`);
  revalidatePath("/dashboard/saved");
  // The phone app opens the new item from its id.
  return { success: true, id: added.id as string };
}

export async function updateRegistryItem(
  itemId: string,
  registryId: string,
  formData: FormData
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const title = formData.get("title") as string;
  const categoryId = formData.get("categoryId") as string;
  const externalUrl = formData.get("externalUrl") as string;
  const imageUrl = formData.get("imageUrl") as string;
  const price = formData.get("price") as string;
  const quantityNeeded = formData.get("quantityNeeded") as string;
  const isEssential = formData.get("isEssential") === "true";
  const isOpenToUsed = formData.get("isOpenToUsed") === "true";
  const minimumCondition = formData.get("minimumCondition") as string;
  const notes = formData.get("notes") as string;
  // The baby checklist entry it counts for, when the dialog changed it. Older
  // versions of the phone app never send it.
  const checklistEntry = parseChecklistEntry(formData.get("checklistEntry"), "item");

  if (!isUuid(itemId) || !isUuid(registryId)) return { error: "Item not found" };

  // An item can be on several of its owner's lists (src/lib/list-items.ts).
  // Its details are the same everywhere, but its category on a list it was
  // placed on belongs to that placement.
  const lists = (await listsForItems([itemId])).get(itemId) ?? [];
  if (!lists.includes(registryId)) return { error: "Item not found" };
  const placedHere = lists[0] !== registryId;
  if (placedHere) {
    const { user: manager, error: authError } = await requireManager(registryId);
    if (authError || !manager) return { error: authError || "Not authorized" };
  }

  // A barcode belongs to the link it was read from (src/lib/gtin.ts). Without
  // a new one, it stays only if the link does. Older versions of the phone
  // app never send one.
  const sentGtin = formData.get("gtin");
  const { data: saved } = await supabase
    .from("registry_items")
    .select("external_url, title, notes, image_url")
    .eq("id", itemId)
    .maybeSingle();
  const newLink = linkToSave(externalUrl, saved?.external_url as string | null | undefined);
  const savedLink = normalizeGtin(sentGtin) ? null : ((saved?.external_url as string | null | undefined) ?? null);

  // Words and a photo already saved go through, so an old one doesn't stop another edit.
  const refused =
    blockedWordsError([title, notes], [saved?.title as string | undefined, saved?.notes as string | undefined]) ??
    (await refusedNewPhotoError(imageUrl, saved?.image_url as string | null | undefined, { item: true }));
  if (refused) return { error: refused };

  const { data: updated, error } = await supabase
    .from("registry_items")
    .update({
      title,
      ...(placedHere ? {} : { category_id: categoryId || null }),
      external_url: newLink,
      image_url: imageUrl || null,
      price: price ? parseFloat(price) : null,
      quantity_needed: quantityNeeded ? parseInt(quantityNeeded) : 1,
      is_essential: isEssential,
      is_open_to_used: isOpenToUsed,
      minimum_condition: isOpenToUsed ? minimumCondition || null : null,
      notes: notes || null,
      ...gtinChange(sentGtin, savedLink, newLink),
      ...(checklistEntry !== undefined ? { checklist_entry: checklistEntry } : {}),
      // The picture picked for it, or "" to go back to the guess. Older app builds never send it.
      ...giftArtColumn(formData.get("giftArt")),
    })
    .eq("id", itemId)
    .select("id");

  if (error) {
    return { error: error.message };
  }
  // The access rules match nothing, without an error, for someone who helps
  // with this list but not with the list the item was first saved to.
  if (!updated || updated.length === 0) {
    return { error: "Only the list's owner can change this item." };
  }

  if (placedHere) {
    // The service-role client skips the access rules, so the category has to
    // be one of this list's.
    let placementCategory: string | null = null;
    if (categoryId) {
      const { data: category } = await supabaseAdmin
        .from("categories")
        .select("id")
        .eq("id", categoryId)
        .eq("registry_id", registryId)
        .maybeSingle();
      placementCategory = (category?.id as string | undefined) ?? null;
    }
    const { error: placementError } = await supabaseAdmin
      .from("registry_item_placements")
      .update({ category_id: placementCategory })
      .eq("item_id", itemId)
      .eq("registry_id", registryId);
    if (placementError) return { error: placementError.message };
  }

  revalidateLists(lists);
  return { success: true };
}

/**
 * Takes an item off this list. An item that's also on the owner's other lists
 * stays on them: taking it off its home list moves its home to the next list
 * it's on. Only an item on no other list is deleted.
 */
export async function deleteRegistryItem(itemId: string, registryId: string) {
  if (!isUuid(itemId) || !isUuid(registryId)) return { error: "Item not found" };
  // Both at once: the page waits for the delete, so every round trip shows.
  // The lists are only used once the manager check passes.
  const [{ user: manager, error: authError }, listsByItem] = await Promise.all([
    requireManager(registryId),
    listsForItems([itemId]),
  ]);
  if (!manager && authError === "Not authenticated") redirect("/login");
  if (authError || !manager) return { error: authError || "Not authorized" };

  const lists = listsByItem.get(itemId) ?? [];
  if (!lists.includes(registryId)) return { error: "Item not found" };

  // An item on no other list is deleted, and its gifts with it. Read them
  // first, so their guests can be told.
  const gifts = lists.length === 1 ? await giftsOnItems([itemId]) : [];
  const result = await removeItemFromList(itemId, registryId);
  if ("error" in result) {
    return { error: result.error };
  }
  if (result.removed === "deleted" && gifts.length > 0) {
    after(() => sendGiftRemovedEmails(gifts));
  }

  revalidateLists(lists);
  return { success: true, removed: result.removed };
}

export async function addCashFund(registryId: string, formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const title = formData.get("title") as string;
  const description = formData.get("description") as string;
  const goalAmount = formData.get("goalAmount") as string;
  // Sent when the fund comes from the baby checklist, such as Diaper Fund.
  const checklistEntry = parseChecklistEntry(formData.get("checklistEntry"), "fund");
  const refusedWord = blockedWordsError([title, description]);
  if (refusedWord) return { error: refusedWord };

  // The create dialog can set the list's payment methods too, so the owner
  // doesn't have to go to settings first. It sends them only when it showed
  // the fields. Older phone app builds never send them.
  if (formData.get("savePaymentMethods") === "1") {
    const { error: managerError } = await requireManager(registryId);
    if (managerError) return { error: managerError };
    const { error: paymentError } = await savePaymentMethods(registryId, formData);
    if (paymentError) return { error: paymentError };
  }

  const { error } = await supabase.from("cash_funds").insert({
    registry_id: registryId,
    title,
    description: description || null,
    goal_amount: goalAmount ? parseFloat(goalAmount) : null,
    ...(checklistEntry !== undefined ? { checklist_entry: checklistEntry } : {}),
  });

  if (error) {
    return { error: error.message };
  }

  track("fund_added", { userId: user.id }, {});
  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

export async function updateCashFund(
  fundId: string,
  registryId: string,
  formData: FormData
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const title = formData.get("title") as string;
  const description = formData.get("description") as string;
  const goalAmount = formData.get("goalAmount") as string;
  const refusedWord = await blockedWordsErrorUnlessSaved([title, description], async () => {
    const { data } = await supabase.from("cash_funds").select("title, description").eq("id", fundId).maybeSingle();
    return [data?.title as string | undefined, data?.description as string | undefined];
  });
  if (refusedWord) return { error: refusedWord };

  const { error } = await supabase
    .from("cash_funds")
    .update({
      title,
      description: description || null,
      goal_amount: goalAmount ? parseFloat(goalAmount) : null,
    })
    .eq("id", fundId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

export async function deleteCashFund(fundId: string, registryId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { error } = await supabase
    .from("cash_funds")
    .delete()
    .eq("id", fundId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

export type ReserveItemResult =
  | { error: string }
  | {
      success: true;
      purchaseId: string;
      status: "reserved" | "purchased";
      reservedUntil: string | null;
      shippingAddress?: string;
      /** The guest's confirmation email was over a limit, so none is coming. */
      confirmationSkipped?: true;
    };

/**
 * A guest reserves an item, which holds it while they buy it, for as long as
 * the list chose (giftHoldHoursFor). The form's listId is the list the guest
 * is on; older app builds don't send it, and get the item's home list's hold.
 * With alreadyBought set, the guest bought it before coming here, so the
 * gift is saved as purchased straight away.
 */
export async function reserveItem(formData: FormData): Promise<ReserveItemResult> {
  const supabase = await createClient();

  const itemId = formData.get("itemId") as string;
  const quantity = parseInt(formData.get("quantity") as string) || 1;
  const buyerName = String(formData.get("buyerName") ?? "").trim();
  const buyerEmail = String(formData.get("buyerEmail") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const alreadyBought = formData.get("alreadyBought") === "1";
  const listId = String(formData.get("listId") ?? "") || null;
  const eventLink = eventLinkFromForm(formData);

  if (!isUuid(itemId)) return { error: "This item isn't on the registry anymore." };
  if (!buyerName || !buyerEmail) return { error: "Add your name and email." };

  // Ensure the gift giver has at least an anonymous session
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    await supabase.auth.signInAnonymously();
  }

  // The hourly job releases reservations that ran out, but the registry page
  // already shows those items as available, so free them up now.
  const released = await releaseExpiredOnItem(itemId).catch((err) => {
    console.error("[gifts] Failed to release expired reservations:", err);
    return [] as string[];
  });

  const holdHours = alreadyBought ? null : await giftHoldHoursFor(itemId, listId);
  const { data: purchaseId, error } = await supabase.rpc("reserve_registry_item", {
    p_item_id: itemId,
    p_quantity: quantity,
    p_buyer_name: buyerName,
    p_buyer_email: buyerEmail,
    p_message: message || null,
    p_hold_hours: holdHours,
  });

  if (error || !purchaseId) {
    if (released.length > 0) after(() => sendReservationEndedEmails(released));
    if (error?.message.startsWith("Not enough quantity")) {
      return { error: "Another guest just reserved this. Pick another gift, or check back in a couple of days." };
    }
    return { error: error?.message ?? "Couldn't reserve this gift. Try again." };
  }

  // Before the emails below, which read hide_giver to decide what owners see,
  // and the list the guest was on for its name, link and address.
  const givenOn = await giftListId(itemId, listId).catch(() => null);
  await Promise.all([
    recordEventGuestOnGift(purchaseId, { itemId }, eventLink, buyerEmail),
    givenOn ? recordGiftList(purchaseId, givenOn) : null,
  ]);

  if (alreadyBought) {
    const { error: confirmError } = await supabaseAdmin.rpc("confirm_registry_gift", {
      p_purchase_id: purchaseId,
    });
    if (confirmError) console.error("[gifts] Failed to confirm a gift bought before reserving:", confirmError);
  }

  // Store the purchase id rather than a flag: the public registry page only
  // reveals the shipping address on return visits when this id matches a live
  // purchase of the item, and purchase ids never appear in public page data.
  // Holding the id is also what lets this guest confirm or release the gift.
  await addToMyGiftsCookie("items", itemId, purchaseId);

  // The address isn't in the public page data, so hand it back to the dialog
  // now that this visitor has reserved a gift.
  const [registryInfo, { data: saved }, confirmation] = await Promise.all([
    givenOn ? getRegistryInfoForBuyer({ listId: givenOn }).catch(() => null) : null,
    supabaseAdmin.from("purchases").select("status, reserved_until").eq("id", purchaseId).single(),
    takeGiftConfirmation(purchaseId),
  ]);

  // Send emails after the response (keeps the function alive). The owners
  // hear about a gift once the guest says they bought it, so a reservation
  // that gets released never reaches them.
  after(async () => {
    try {
      if (alreadyBought) await sendGiftConfirmedEmails(purchaseId, "visitor", confirmation.allow);
      else await sendReservationEmail(purchaseId, confirmation.allow);
      await sendReservationEndedEmails(released);
    } catch (err) {
      console.error("[email] Failed to send reserve emails:", err);
    }
  });

  if (registryInfo) revalidatePath(`/r/${registryInfo.slug}`);

  track("gift_reserved", { guest: true }, { guest_signed_in: Boolean(user && !user.is_anonymous) });

  const open = saved ? isOpenReservation(saved) : !alreadyBought;
  return {
    success: true,
    purchaseId,
    status: open ? "reserved" : "purchased",
    reservedUntil: open ? saved?.reserved_until ?? null : null,
    shippingAddress: registryInfo?.shippingAddress,
    ...(confirmation.skipped ? { confirmationSkipped: true } : {}),
  };
}

/**
 * Loads a gift a guest wants to change. The purchase id is the guest's proof:
 * it's only in their gifts cookie and their own emails, never in public page
 * data, the same rule the registry page uses to show them the address.
 */
async function loadGuestGift(purchaseId: string) {
  if (!isUuid(purchaseId)) return null;
  const { data: purchase } = await supabaseAdmin
    .from("purchases")
    .select("id, status, registry_item_id")
    .eq("id", purchaseId)
    .single();
  if (!purchase?.registry_item_id) return null;

  const { data: item } = await supabaseAdmin
    .from("registry_items")
    .select("is_parent_purchased, registry_id")
    .eq("id", purchase.registry_item_id)
    .single();
  if (!item) return null;

  const { data: registry } = await supabaseAdmin
    .from("registries")
    .select("slug")
    .eq("id", item.registry_id)
    .single();
  return {
    purchase,
    slug: registry?.slug as string | undefined,
    // Money sent for an item the owners bought themselves. It's saved as
    // given when the guest sends it, so there's nothing to confirm.
    isCover: !!item.is_parent_purchased,
  };
}

/** The guest bought the item they reserved. `confirmationSkipped` as in reserveItem. */
export async function confirmGift(
  purchaseId: string,
): Promise<{ error?: string; success?: true; confirmationSkipped?: true }> {
  const gift = await loadGuestGift(purchaseId);
  if (!gift || gift.isCover) return { error: "We couldn't find this gift." };
  if (gift.purchase.status === "cancelled") {
    return { error: "This reservation ended, so the item went back on the list." };
  }

  const { data: changed, error } = await supabaseAdmin.rpc("confirm_registry_gift", {
    p_purchase_id: purchaseId,
  });
  if (error) return { error: error.message };

  const confirmation = changed ? await takeGiftConfirmation(purchaseId) : null;
  if (confirmation) {
    after(async () => {
      try {
        await sendGiftConfirmedEmails(purchaseId, "visitor", confirmation.allow);
      } catch (err) {
        console.error("[email] Failed to send gift confirmed emails:", err);
      }
    });
  }

  if (gift.slug) revalidatePath(`/r/${gift.slug}`);
  return { success: true, ...(confirmation?.skipped ? { confirmationSkipped: true } : {}) };
}

/**
 * The guest isn't getting the item after all, or didn't send the money for an
 * item the owners bought, so it goes back on the list. release_registry_gift
 * leaves the fulfilled count alone for the second kind.
 */
export async function releaseGift(purchaseId: string): Promise<{ error?: string; success?: true }> {
  const gift = await loadGuestGift(purchaseId);
  if (!gift) return { error: "We couldn't find this gift." };

  const { error } = await supabaseAdmin.rpc("release_registry_gift", {
    p_purchase_id: purchaseId,
  });
  if (error) return { error: error.message };

  if (gift.slug) revalidatePath(`/r/${gift.slug}`);
  return { success: true };
}

// ============================================================================
// Phase 2-5: New server actions
// ============================================================================

export async function createCategory(registryId: string, name: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // The extension makes categories the same way (src/lib/list-categories.ts).
  const result = await addListCategory(supabase, registryId, name);
  if ("error" in result) {
    return { error: result.error };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true, category: result.category };
}

export async function updateCategory(
  categoryId: string,
  registryId: string,
  name: string
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { error } = await supabase
    .from("categories")
    .update({ name })
    .eq("id", categoryId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

export async function deleteCategory(categoryId: string, registryId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", categoryId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

export async function updatePaymentMethods(
  registryId: string,
  formData: FormData
) {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const { error } = await savePaymentMethods(registryId, formData);
  if (error) return { error };

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

/**
 * Saves the venmo, paypal and zelle fields as the list's payment methods,
 * replacing all three. The caller checks that the user manages the list.
 */
async function savePaymentMethods(registryId: string, formData: FormData): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const venmo = (formData.get("venmo") as string)?.trim() || undefined;
  const paypal = (formData.get("paypal") as string)?.trim() || undefined;
  const zelle = (formData.get("zelle") as string)?.trim() || undefined;

  const { data: registry } = await supabase
    .from("registries")
    .select("settings")
    .eq("id", registryId)
    .single();

  if (!registry) {
    return { error: "Registry not found" };
  }

  const settings = (registry.settings as Record<string, unknown>) || {};
  settings.payment_methods = { venmo, paypal, zelle };

  const { error } = await supabase
    .from("registries")
    .update({ settings })
    .eq("id", registryId);

  return { error: error?.message ?? null };
}

/** Puts a list's gift funds above its items or after them, on its page and the guests'. */
export async function setFundsPosition(registryId: string, position: FundsPosition): Promise<{ error: string | null }> {
  if (position !== "top" && position !== "bottom") return { error: "Choose top or bottom." };

  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const supabase = await createClient();
  const { data: registry } = await supabase.from("registries").select("settings, slug").eq("id", registryId).single();
  if (!registry) return { error: "Registry not found" };

  const settings = { ...((registry.settings as Record<string, unknown>) || {}), [FUNDS_POSITION_SETTING]: position };
  const { error } = await supabase.from("registries").update({ settings }).eq("id", registryId);
  if (error) return { error: error.message };

  revalidatePath(`/dashboard/registry/${registryId}`);
  revalidatePath(`/r/${registry.slug}`);
  return { error: null };
}

/**
 * How long a reservation on this list holds an item, in hours: one of
 * GIFT_HOLD_CHOICES. Any manager can change it. Reservations already made
 * keep the end time they were given.
 */
export async function setGiftHold(registryId: string, hours: number): Promise<{ error: string | null }> {
  if (!isGiftHoldChoice(hours)) return { error: "Choose how long to hold a gift." };

  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const supabase = await createClient();
  const { data: registry } = await supabase.from("registries").select("settings, slug").eq("id", registryId).single();
  if (!registry) return { error: "Registry not found" };

  const settings = { ...((registry.settings as Record<string, unknown>) || {}), [GIFT_HOLD_SETTING]: hours };
  const { error } = await supabase.from("registries").update({ settings }).eq("id", registryId);
  if (error) return { error: error.message };

  revalidatePath(`/dashboard/registry/${registryId}/settings`);
  revalidatePath(`/r/${registry.slug}`);
  return { error: null };
}

/**
 * "I manage this list for someone else" (`for_child`), and the older on and off choice for what's
 * been reserved, which older app builds still send. Newer pages save the
 * level with setGiftVisibility (src/lib/actions/gift-visibility.ts). Only the
 * owner can change them, since they decide what the owner sees. Co-managers
 * always see what's been reserved.
 *
 * While an event that hides gifts holds the list, an older build can't turn
 * hiding off: it can't show the warning, and the hosts would never hear.
 */
export async function updateReservationPrivacy(
  registryId: string,
  input: { hide: boolean; forChild: boolean }
): Promise<{ error?: string; success?: true }> {
  const { user, role, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };
  if (role !== "owner") return { error: "Only the list's owner can change this." };

  const { data: registry } = await supabaseAdmin
    .from("registries")
    .select("settings")
    .eq("id", registryId)
    .single();
  if (!registry) return { error: "Registry not found" };

  const current = (registry.settings as Record<string, unknown>) || {};
  let settings: Record<string, unknown>;
  if (input.forChild) {
    // A list kept for a child always shows what's been reserved, and no event holds it.
    settings = { ...settingsWithVisibility(current, "full", "owner"), for_child: true };
    delete settings.event_hold;
  } else {
    // Turning it on keeps "What's been gifted" if that's what it was.
    const was = giftVisibility({ ...current, for_child: false });
    const level = input.hide ? (was === "full" ? "hidden" : was) : "full";
    if (level === "full" && current.event_hold && (await holdEventsFor(registryId, user.id)).length > 0) {
      return { error: "An event is hiding gifts on this list. Update the app to change this." };
    }
    settings = { ...settingsWithVisibility(current, level, "owner"), for_child: false };
    if (level === "full") delete settings.event_hold;
  }

  const { error } = await supabaseAdmin.from("registries").update({ settings }).eq("id", registryId);
  if (error) return { error: error.message };

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/registry/${registryId}`);
  revalidatePath(`/dashboard/registry/${registryId}/settings`);
  return { success: true };
}

export async function updateShippingAddress(
  registryId: string,
  address: string
) {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const supabase = await createClient();
  const { data: registry } = await supabase
    .from("registries")
    .select("settings")
    .eq("id", registryId)
    .single();

  if (!registry) {
    return { error: "Registry not found" };
  }

  const settings = (registry.settings as Record<string, unknown>) || {};
  settings.shipping_address = address.trim() || null;

  const { error } = await supabase
    .from("registries")
    .update({ settings })
    .eq("id", registryId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  revalidatePath(`/dashboard/registry/${registryId}/settings`);
  return { success: true };
}

export async function updateRetailerRegistries(
  registryId: string,
  registries: { store: string; url: string }[]
) {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  if (!Array.isArray(registries) || registries.length > MAX_RETAILER_REGISTRIES) {
    return { error: "Invalid store registries" };
  }

  // Server actions can be called directly, so check every entry here too.
  const cleaned: RetailerRegistry[] = [];
  for (const entry of registries) {
    const store = entry?.store;
    const rawUrl = typeof entry?.url === "string" ? entry.url.trim() : "";
    if (!isStoreId(store)) return { error: "Unknown store" };
    if (cleaned.some((r) => r.store === store)) {
      return { error: `You've already linked a ${getStore(store).name} registry.` };
    }
    const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    if (!rawUrl || url.length > 2000 || !isLinkForStore(url, store)) {
      return { error: `That doesn't look like a ${getStore(store).name} link.` };
    }
    cleaned.push({ store, url });
  }

  const supabase = await createClient();
  const { data: registry } = await supabase
    .from("registries")
    .select("settings")
    .eq("id", registryId)
    .single();

  if (!registry) {
    return { error: "Registry not found" };
  }

  const settings = (registry.settings as Record<string, unknown>) || {};
  settings.retailer_registries = cleaned;

  const { error } = await supabase
    .from("registries")
    .update({ settings })
    .eq("id", registryId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  revalidatePath(`/dashboard/registry/${registryId}/settings`);
  return { success: true, registries: cleaned };
}

/** Records a welcome box the owner asked for, or turns perk emails on or off. */
export async function updateStorePerks(
  registryId: string,
  change: { welcomeBoxDone?: { store: string; done: boolean }; emails?: boolean }
) {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  // Server actions can be called directly, so check the input here too.
  const welcomeBox = change?.welcomeBoxDone;
  if (welcomeBox && (!isStoreId(welcomeBox.store) || typeof welcomeBox.done !== "boolean")) {
    return { error: "Invalid store perk" };
  }
  if (change?.emails !== undefined && typeof change.emails !== "boolean") {
    return { error: "Invalid store perk" };
  }

  const supabase = await createClient();
  const { data: registry } = await supabase
    .from("registries")
    .select("settings")
    .eq("id", registryId)
    .single();

  if (!registry) {
    return { error: "Registry not found" };
  }

  const settings = (registry.settings as Record<string, unknown>) || {};
  const state = parseStorePerksState(settings);
  if (welcomeBox && isStoreId(welcomeBox.store)) {
    const store = welcomeBox.store;
    state.welcomeBoxDone = welcomeBox.done
      ? [...new Set([...state.welcomeBoxDone, store])]
      : state.welcomeBoxDone.filter((s) => s !== store);
  }
  if (typeof change.emails === "boolean") {
    state.emails = change.emails;
  }
  settings.store_perks = storePerksSettings(state);

  const { error } = await supabase
    .from("registries")
    .update({ settings })
    .eq("id", registryId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

/**
 * Stops the dashboard reminding the owner that these items have plain store
 * links. Items added with a plain link later still get a reminder.
 */
export async function hidePlainLinkReminders(registryId: string, itemIds: string[]) {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  // Server actions can be called directly, so check the input here too.
  if (!Array.isArray(itemIds) || itemIds.length === 0 || itemIds.length > 500 || !itemIds.every(isUuid)) {
    return { error: "Invalid items" };
  }

  const supabase = await createClient();
  const [{ data: registry }, { data: items }] = await Promise.all([
    supabase.from("registries").select("settings").eq("id", registryId).single(),
    supabase.from("registry_items").select("id").eq("registry_id", registryId),
  ]);

  if (!registry) {
    return { error: "Registry not found" };
  }

  // Only items still on the registry, so the list doesn't keep growing.
  const onRegistry = new Set((items ?? []).map((i) => i.id as string));
  const settings = (registry.settings as Record<string, unknown>) || {};
  settings.hidden_plain_link_items = [
    ...new Set([...parseHiddenPlainLinkItems(settings), ...itemIds]),
  ].filter((id) => onRegistry.has(id));

  const { error } = await supabase
    .from("registries")
    .update({ settings })
    .eq("id", registryId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

export async function updateZipCode(
  registryId: string,
  formData: FormData
) {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const supabase = await createClient();
  const zipCode = (formData.get("zipCode") as string)?.trim() || undefined;
  const taxEnabled = formData.get("taxEnabled") === "true";

  const { data: registry } = await supabase
    .from("registries")
    .select("settings")
    .eq("id", registryId)
    .single();

  if (!registry) {
    return { error: "Registry not found" };
  }

  const settings = (registry.settings as Record<string, unknown>) || {};
  settings.zip_code = zipCode || null;
  settings.tax_enabled = taxEnabled;

  const { error } = await supabase
    .from("registries")
    .update({ settings })
    .eq("id", registryId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  revalidatePath(`/dashboard/registry/${registryId}/settings`);
  return { success: true };
}

/**
 * Saves the zip code typed into the item dialogs' sales tax prompt, which
 * shows when an item is marked as bought on a list with none, and turns the
 * estimates on. With a price, it answers with the tax on it, as estimateTax
 * does. `tax` is null where there's no sales tax. The phone app calls it too.
 */
export async function saveTaxZip(
  registryId: string,
  zipCode: string,
  price?: number | null,
): Promise<
  | { error: string }
  | { error: null; zipCode: string; tax: { priceWithTax: string; taxRate: number } | null }
> {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const zip = typeof zipCode === "string" ? fiveDigitZip(zipCode) : null;
  if (!zip || !isKnownZip(zip)) return { error: "We don't know that zip code." };

  const supabase = await createClient();
  const { data: registry } = await supabase.from("registries").select("settings").eq("id", registryId).single();
  if (!registry) return { error: "Registry not found" };

  const settings = { ...((registry.settings as Record<string, unknown>) || {}), zip_code: zip, tax_enabled: true };
  const { error } = await supabase.from("registries").update({ settings }).eq("id", registryId);
  if (error) return { error: error.message };

  const tax = typeof price === "number" && price > 0 ? await getEstimatedTax(zip, price) : null;
  revalidatePath(`/dashboard/registry/${registryId}`);
  revalidatePath(`/dashboard/registry/${registryId}/settings`);
  return { error: null, zipCode: zip, tax };
}

/**
 * Saves a change to the "Finish setting up" card on a registry's page
 * (src/lib/list-setup.ts), for everyone who manages it: `dismissed` hides the
 * card for good, and `shared` ticks its Share step once someone copied the
 * link. The phone app calls it too.
 */
export async function setListSetup(
  registryId: string,
  change: { dismissed?: boolean; shared?: boolean },
): Promise<{ error: string | null }> {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const changes: Record<string, true> = {};
  if (change?.dismissed === true) changes.setup_dismissed = true;
  if (change?.shared === true) changes.setup_shared = true;
  if (Object.keys(changes).length === 0) return { error: "Nothing to change." };

  const supabase = await createClient();
  const { data: registry } = await supabase.from("registries").select("settings").eq("id", registryId).single();
  if (!registry) return { error: "Registry not found" };

  const settings = { ...((registry.settings as Record<string, unknown>) || {}), ...changes };
  const { error } = await supabase.from("registries").update({ settings }).eq("id", registryId);
  if (error) return { error: error.message };

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { error: null };
}

/**
 * Hides the "Planning a party?" prompt on a registry's page, for everyone who
 * manages it. The page then offers a smaller "Plan an event" button instead.
 */
export async function dismissEventPrompt(registryId: string): Promise<{ error: string | null }> {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const supabase = await createClient();
  const { data: registry } = await supabase
    .from("registries")
    .select("settings")
    .eq("id", registryId)
    .single();
  if (!registry) return { error: "Registry not found" };

  const settings = { ...((registry.settings as Record<string, unknown>) || {}), event_prompt_dismissed: true };
  const { error } = await supabase.from("registries").update({ settings }).eq("id", registryId);
  if (error) return { error: error.message };

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { error: null };
}

/**
 * Saves a list's header: its band's color and pattern, its title's font and
 * where its photo goes (src/lib/list-headers.ts).
 * Any manager can change it, like the list's other settings. Only older
 * builds of the phone app call it, as registry.setListHeader: the website and
 * the app now save a whole design (setListDesign). On a list with a design, only what changed moves in it.
 */
export async function setListHeader(registryId: string, choice: unknown): Promise<{ error: string | null }> {
  const header = parseHeaderChoice(choice);
  if (!header) return { error: "Choose a color and a pattern." };

  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const supabase = await createClient();
  const { data: registry } = await supabase.from("registries").select("settings, slug").eq("id", registryId).single();
  if (!registry) return { error: "Registry not found" };

  const before = headerChoice(registry.settings);
  const after = mergeHeaderChoice(before, header);
  const design = listDesign(registry.settings);
  const settings = {
    ...((registry.settings as Record<string, unknown>) || {}),
    [HEADER_SETTING]: after,
    ...(design && { [DESIGN_SETTING]: storeListDesign(designWithHeader(design, before, after)) }),
  };
  const { error } = await supabase.from("registries").update({ settings }).eq("id", registryId);
  if (error) return { error: error.message };

  revalidatePath(`/dashboard/registry/${registryId}`);
  revalidatePath(`/r/${registry.slug}`);
  return { error: null };
}

/**
 * Saves a list's design (src/lib/list-design.ts), and the closest header for
 * the list's cards and older app builds. Any manager can change it. The phone
 * app calls it too, as registry.setListDesign.
 */
export async function setListDesign(registryId: string, value: unknown): Promise<{ error: string | null }> {
  const design = readListDesign(value);
  if (!design) return { error: "Choose a design." };

  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const supabase = await createClient();
  const { data: registry } = await supabase.from("registries").select("settings, slug").eq("id", registryId).single();
  if (!registry) return { error: "Registry not found" };

  const settings = {
    ...((registry.settings as Record<string, unknown>) || {}),
    [HEADER_SETTING]: headerFromDesign(design),
    [DESIGN_SETTING]: storeListDesign(design),
  };
  const { error } = await supabase.from("registries").update({ settings }).eq("id", registryId);
  if (error) return { error: error.message };

  revalidatePath(`/dashboard/registry/${registryId}`);
  revalidatePath(`/r/${registry.slug}`);
  return { error: null };
}

/**
 * Marks a baby checklist entry as registered somewhere else, or takes the mark
 * off. `entryName` is the entry's key, or its name: older versions of the
 * phone app send the name.
 */
export async function toggleChecklistDismissed(
  registryId: string,
  entryName: string,
  dismissed: boolean
) {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const info = typeof entryName === "string" ? checklistEntryNamed(entryName) : undefined;
  if (!info) return { error: "That isn't on the checklist." };

  const supabase = await createClient();
  const { data: registry } = await supabase
    .from("registries")
    .select("settings")
    .eq("id", registryId)
    .single();

  if (!registry) {
    return { error: "Registry not found" };
  }

  const settings = (registry.settings as Record<string, unknown>) || {};
  const saved = Array.isArray(settings.checklist_dismissed) ? (settings.checklist_dismissed as unknown[]) : [];
  // Older lists saved the entry's lowercased name. Drop every form of this
  // entry, then save its key if it's marked.
  const forms = new Set(
    [info.entry.key, info.entry.name, ...(info.entry.formerNames ?? [])].map((name) => name.toLowerCase()),
  );
  const kept = saved.filter((value) => typeof value === "string" && !forms.has(value.toLowerCase())) as string[];
  settings.checklist_dismissed = dismissed ? [...kept, info.entry.key] : kept;

  const { error } = await supabase
    .from("registries")
    .update({ settings })
    .eq("id", registryId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  revalidatePath(`/dashboard/registry/${registryId}/checklist`);
  return { success: true };
}

/**
 * Chooses which baby checklist entry an item or gift fund on this list counts
 * for: an entry's key, "none" for no entry, or null to go back to matching by
 * its name. The checklist page and the item dialogs use it.
 */
export async function setChecklistEntry(
  registryId: string,
  target: { itemId?: string; fundId?: string },
  entry: string | null,
): Promise<{ error: string | null }> {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const kind = target?.fundId ? "fund" : "item";
  const id = target?.fundId ?? target?.itemId;
  if (typeof id !== "string" || !isUuid(id)) return { error: "Item not found" };
  const value = parseChecklistEntry(entry ?? "", kind);
  if (value === undefined) return { error: "That isn't on the checklist." };

  const supabase = await createClient();
  if (kind === "fund") {
    const { data: updated, error } = await supabase
      .from("cash_funds")
      .update({ checklist_entry: value })
      .eq("id", id)
      .eq("registry_id", registryId)
      .select("id");
    if (error) return { error: error.message };
    if (!updated || updated.length === 0) return { error: "Gift fund not found" };
  } else {
    // An item can be on several of its owner's lists (src/lib/list-items.ts).
    // Its checklist entry is the same on all of them.
    const lists = (await listsForItems([id])).get(id) ?? [];
    if (!lists.includes(registryId)) return { error: "Item not found" };
    const { data: updated, error } = await supabase
      .from("registry_items")
      .update({ checklist_entry: value })
      .eq("id", id)
      .select("id");
    if (error) return { error: error.message };
    // The access rules match nothing for someone who helps with this list but
    // not with the list the item was first saved to.
    if (!updated || updated.length === 0) return { error: "Only the list's owner can change this item." };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  revalidatePath(`/dashboard/registry/${registryId}/checklist`);
  return { error: null };
}

/**
 * Sales tax the "…" menu added when it marked an item as bought, so
 * unmarking it there can take the tax off again.
 */
export type BoughtTax = { priceBeforeTax: number; priceWithTax: number; taxRate: number };

/**
 * Marks an item as bought by its manager, or unmarks it.
 *
 * The dialogs add sales tax to the price themselves and call this without
 * options. A quick mark from an item's "…" menu (on the website, or its
 * long-press card in the app) passes `addTax`: the price then gets the list's
 * estimated sales tax, as the dialogs add, and the result says what was added.
 * Unmarking passes that back as `removeTax`, which puts the old price back
 * while the item still has the price with tax. Older app builds send neither.
 */
export async function toggleParentPurchased(
  itemId: string,
  registryId: string,
  purchased: boolean,
  options?: { addTax?: boolean; removeTax?: BoughtTax | null },
): Promise<{ error: string } | { success: true; tax?: BoughtTax }> {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const supabase = await createClient();
  const { data: item } = await supabase
    .from("registry_items")
    .select("id, quantity_needed, registry_id, price, is_parent_purchased")
    .eq("id", itemId)
    .single();

  // The item can be on this list through a placement (src/lib/list-items.ts).
  const lists = item ? (await listsForItems([itemId])).get(itemId) ?? [] : [];
  if (!item || !lists.includes(registryId)) {
    return { error: "Item not found" };
  }

  const price = item.price == null ? null : Number(item.price);
  let tax: BoughtTax | undefined;
  let newPrice: number | undefined;
  if (purchased && options?.addTax && !item.is_parent_purchased && price && price > 0) {
    // The tax of the list the manager is on, as the dialogs use the page's.
    const { data: registry } = await supabase
      .from("registries")
      .select("settings")
      .eq("id", registryId)
      .single();
    const settings = (registry?.settings as Record<string, unknown> | null) ?? {};
    const zip = settings.tax_enabled !== false && typeof settings.zip_code === "string" ? settings.zip_code : null;
    const estimate = zip ? await getEstimatedTax(zip, price) : null;
    if (estimate) {
      newPrice = Number(estimate.priceWithTax);
      tax = { priceBeforeTax: price, priceWithTax: newPrice, taxRate: estimate.taxRate };
    }
  }
  const removeTax = options?.removeTax;
  if (
    !purchased &&
    item.is_parent_purchased &&
    removeTax &&
    typeof removeTax.priceBeforeTax === "number" &&
    removeTax.priceBeforeTax > 0 &&
    price === removeTax.priceWithTax
  ) {
    newPrice = removeTax.priceBeforeTax;
  }

  // A database trigger sets quantity_fulfilled whenever is_parent_purchased
  // changes, so unmarking keeps guests' gifts counted
  // (20261113213004_gift_counts.sql). The value sent here only applies until
  // that migration runs.
  const { data: updated, error } = await supabase
    .from("registry_items")
    .update({
      is_parent_purchased: purchased,
      quantity_fulfilled: purchased ? item.quantity_needed : 0,
      ...(newPrice !== undefined ? { price: newPrice } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", itemId)
    .select("id");

  if (error) {
    return { error: error.message };
  }
  if (!updated || updated.length === 0) {
    return { error: "Only the list's owner can change this item." };
  }

  revalidateLists(lists);
  return tax ? { success: true, tax } : { success: true };
}

/**
 * What happens to an item a manager bought themselves (src/lib/gifts.ts):
 * whether guests can cover it, and whether it counts as gifted. Either can be
 * left out to keep it. The phone app calls this too.
 */
export async function setBoughtItemChoice(
  itemId: string,
  registryId: string,
  choice: { guestsCanCover?: boolean; markedGifted?: boolean },
) {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const changes: { guests_can_cover?: boolean; marked_gifted?: boolean } = {};
  if (typeof choice?.guestsCanCover === "boolean") changes.guests_can_cover = choice.guestsCanCover;
  if (typeof choice?.markedGifted === "boolean") changes.marked_gifted = choice.markedGifted;
  if (Object.keys(changes).length === 0) return { error: "Nothing to change." };

  const supabase = await createClient();
  const { data: item } = await supabase
    .from("registry_items")
    .select("id, is_parent_purchased")
    .eq("id", itemId)
    .single();

  // The item can be on this list through a placement (src/lib/list-items.ts).
  const lists = item ? (await listsForItems([itemId])).get(itemId) ?? [] : [];
  if (!item || !lists.includes(registryId)) return { error: "Item not found" };
  if (!item.is_parent_purchased) return { error: "Mark it as bought first." };

  const { data: updated, error } = await supabase
    .from("registry_items")
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq("id", itemId)
    .select("id");

  if (error) return { error: error.message };
  if (!updated || updated.length === 0) return { error: "Only the list's owner can change this item." };

  revalidateLists(lists);
  return { success: true };
}

/**
 * A manager marks an item as gifted themselves and says who gave it
 * (src/lib/gifts.ts). It's saved as a gift, so it counts like a guest's.
 * Nobody is emailed. Taking it back is cancelReservation, as for any gift.
 * The phone app calls this too.
 */
export async function recordGift(
  itemId: string,
  registryId: string,
  input: RecordedGiftInput,
): Promise<{ error: string } | { success: true; purchaseId: string }> {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };
  if (!isUuid(itemId)) return { error: "Item not found" };

  // The item can be on this list through a placement (src/lib/list-items.ts).
  const [{ data: item }, lists] = await Promise.all([
    supabaseAdmin
      .from("registry_items")
      .select("id, quantity_needed, quantity_fulfilled, is_parent_purchased, marked_gifted, purchases(status, quantity)")
      .eq("id", itemId)
      .maybeSingle(),
    listsForItems([itemId]).then((byItem) => byItem.get(itemId) ?? []),
  ]);
  if (!item || !lists.includes(registryId)) return { error: "Item not found" };

  const checked = checkRecordedGift(input, leftToMarkGifted(item, item.purchases ?? []));
  if ("error" in checked) return checked;
  const { gift } = checked;

  const { data: purchaseId, error } = await supabaseAdmin.rpc("record_registry_gift", {
    p_item_id: itemId,
    p_recorded_by: user.id,
    p_buyer_name: gift.name,
    p_buyer_email: gift.email,
    p_quantity: gift.quantity,
    p_message: gift.note,
  });
  if (error || !purchaseId) {
    console.error("[gifts] Failed to record a gift:", error);
    const left = error?.message.match(/^Only (\d+) left to give/);
    return { error: left ? `Only ${left[1]} left to give.` : "Couldn't save it. Try again." };
  }

  revalidateLists(lists);
  return { success: true, purchaseId: purchaseId as string };
}

/**
 * A manager fixes a gift's details, such as after a guest says they made a
 * mistake (src/lib/gifts.ts). They can change only a gift this list's page
 * shows them. Nobody is emailed. The phone app calls this too.
 */
export async function updateGift(
  purchaseId: string,
  registryId: string,
  input: GiftEditInput,
): Promise<{ error: string } | { success: true }> {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };
  const notFound = { error: "This gift isn't on the list anymore." };
  if (!isUuid(purchaseId)) return notFound;

  const { data: gift } = await supabaseAdmin
    .from("purchases")
    .select(
      "id, registry_item_id, cash_fund_id, buyer_name, buyer_email, quantity, message, status, reserved_until, hide_giver, created_at, recorded_by, event_guest_id",
    )
    .eq("id", purchaseId)
    .maybeSingle();
  if (!gift?.registry_item_id) return notFound;
  const itemId = gift.registry_item_id as string;

  // The item can be on this list through a placement (src/lib/list-items.ts).
  const [{ data: item }, { data: registry }, lists] = await Promise.all([
    supabaseAdmin
      .from("registry_items")
      .select("id, quantity_needed, quantity_fulfilled, is_parent_purchased, marked_gifted, purchases(status, quantity)")
      .eq("id", itemId)
      .maybeSingle(),
    supabaseAdmin.from("registries").select("id, owner_id, settings").eq("id", registryId).maybeSingle(),
    listsForItems([itemId]).then((byItem) => byItem.get(itemId) ?? []),
  ]);
  if (!item || !registry || !lists.includes(registryId)) return notFound;

  // An owner who hides who gave what can fix only a gift that's been revealed
  // to them.
  const { shown, hidden } = await giftShownToManager({ gift, registry, lists, userId: user.id });
  if (!shown) return notFound;
  if (gift.status === "cancelled") return { error: "This gift was cancelled." };
  if (!canEditGift(gift)) return { error: "A secret giver's gift can't be changed." };

  const saved = { ...gift, recorded: Boolean(gift.recorded_by) };
  const checked = checkGiftEdit(saved, input, {
    most: mostForGift(gift, leftToMarkGifted(item, item.purchases ?? [])),
    detailsOnly: hidden,
  });
  if ("error" in checked) return checked;
  const { edit } = checked;

  const { error } = await supabaseAdmin.rpc("update_registry_gift", {
    p_purchase_id: purchaseId,
    p_buyer_name: edit.name,
    p_buyer_email: edit.email,
    p_quantity: edit.quantity,
    p_message: edit.note,
    p_created_at: edit.givenAt,
  });
  if (error) {
    console.error("[gifts] Failed to change a gift:", error);
    const most = error.message.match(/^Only (\d+) left to give/);
    return { error: most ? `It can be ${most[1]} at most.` : "Couldn't save it. Try again." };
  }

  revalidateLists(lists);
  return { success: true };
}

export async function cancelReservation(
  purchaseId: string,
  registryId: string
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Read first, for the guest's email. The RPC checks that the caller
  // manages the list, so nothing is sent unless it succeeds.
  const reservation = isUuid(purchaseId) ? await reservationToCancel(purchaseId) : null;

  const { error } = await supabase.rpc("cancel_reservation", {
    p_purchase_id: purchaseId,
    p_owner_id: user.id,
  });

  if (error) {
    return { error: error.message };
  }

  if (reservation) after(() => sendReservationCancelledEmail(reservation));
  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

export async function contributeToCashFund(formData: FormData) {
  const supabase = await createClient();

  const fundId = formData.get("fundId") as string;
  const amount = parseFloat(formData.get("amount") as string);
  const buyerName = formData.get("buyerName") as string;
  const buyerEmail = formData.get("buyerEmail") as string;
  const message = formData.get("message") as string;

  // reserve_cash_fund refuses these too (20261113213004_gift_counts.sql).
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "Enter an amount above $0." };
  }

  // Ensure the gift giver has at least an anonymous session
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    await supabase.auth.signInAnonymously();
  }

  const { data, error } = await supabase.rpc("reserve_cash_fund", {
    p_fund_id: fundId,
    p_buyer_name: buyerName,
    p_amount: amount,
    p_buyer_email: buyerEmail,
    p_message: message || null,
  });

  if (error) {
    return { error: error.message };
  }

  // Before the owners' email below, which leaves out a Secret Santa's name.
  const { hideGiver } = data
    ? await recordEventGuestOnGift(data as string, { fundId }, eventLinkFromForm(formData))
    : { hideGiver: false };

  // Added to what this guest gave to the fund before, since they can give again.
  const cookieStore = await cookies();
  cookieStore.set(MY_GIFTS_COOKIE, withFundGift(cookieStore.get(MY_GIFTS_COOKIE)?.value, fundId, amount), MY_GIFTS_COOKIE_OPTIONS);

  // The emails count against the list's visitor email limit. The guest's own
  // is taken now, so the page can say when none is coming.
  const { data: fund } = await supabaseAdmin.from("cash_funds").select("title, registry_id").eq("id", fundId).single();
  const { data: list } = fund
    ? await supabaseAdmin.from("registries").select("owner_id").eq("id", fund.registry_id).single()
    : { data: null };
  const allow = fund
    ? visitorEmailAllowance({ pageId: fund.registry_id, ownerId: list?.owner_id ?? null }, "gift")
    : takenAllowance(false);
  const confirmed = buyerEmail ? (await allow(1, buyerEmail)) > 0 : false;

  // Send email notifications after the response
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  after(async () => {
    try {
      const registryInfo = await getRegistryInfoForBuyer({ fundId });
      if (fund) {
        await notifyCashFundContribution({
          allow,
          fundId,
          purchaseId: (data as string | null) ?? undefined,
          fundTitle: fund.title,
          buyerName,
          hideGiver,
          amount,
          message: message || null,
        });
        if (buyerEmail && registryInfo) {
          const registryUrl = buildBuyerRegistryUrl({ siteUrl, slug: registryInfo.slug, buyerEmail });
          // Saved by recordEventGuestOnGift when the guest came from an invitation.
          const { data: gift } = data
            ? await supabaseAdmin.from("purchases").select("event_guest_id").eq("id", data as string).maybeSingle()
            : { data: null };
          const eventGuestId = (gift?.event_guest_id as string | null | undefined) ?? null;
          await confirmCashFundContribution({
            allow: takenAllowance(confirmed),
            buyerEmail,
            buyerName,
            fundTitle: fund.title,
            amount,
            parentName: registryInfo.parentName,
            sight: await loadGiftSight({ listIds: [fund.registry_id], eventGuestId, secret: hideGiver }),
            registryTitle: registryInfo.registryTitle,
            paymentMethods: registryInfo.paymentMethods,
            registryUrl,
          });
        }
      }
    } catch (err) {
      console.error("[email] Failed to send fund contribution emails:", err);
    }
  });

  track("fund_contribution", { guest: true }, {});
  return { success: true, purchaseId: data, ...(buyerEmail && !confirmed ? { confirmationSkipped: true as const } : {}) };
}

export async function suggestItem(formData: FormData) {
  const supabase = await createClient();

  const registryId = formData.get("registryId") as string;
  const title = formData.get("title") as string;
  const externalUrl = formData.get("externalUrl") as string;
  const price = formData.get("price") as string;
  const notes = formData.get("notes") as string;
  let suggestedByName = formData.get("suggestedByName") as string;
  let suggestedByEmail = formData.get("suggestedByEmail") as string;
  const refusedWord = blockedWordsError([title, notes]);
  if (refusedWord) return { error: refusedWord };

  // A Secret Santa suggesting something for the person they drew shows as
  // "Secret Santa", the same as their gifts do (recordEventGuestOnGift).
  if (isUuid(registryId) && (await isSecretSantaFor(registryId, eventLinkFromForm(formData)))) {
    suggestedByName = SECRET_GIVER_NAME;
    suggestedByEmail = "";
  }

  // Ensure the guest has at least an anonymous session
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    await supabase.auth.signInAnonymously();
  }

  const { error } = await supabase.from("suggestions").insert({
    registry_id: registryId,
    title,
    external_url: linkToSave(externalUrl),
    price: price ? parseFloat(price) : null,
    notes: notes || null,
    suggested_by_name: suggestedByName,
    suggested_by_email: suggestedByEmail || null,
  });

  if (error) {
    return { error: error.message };
  }

  // Send email notification after the response. It counts against the
  // list's visitor email limit.
  after(async () => {
    try {
      const { data: list } = await supabaseAdmin
        .from("registries")
        .select("owner_id")
        .eq("id", registryId)
        .single();
      await notifyNewSuggestion({
        allow: visitorEmailAllowance({ pageId: registryId, ownerId: list?.owner_id ?? null }, "suggestion"),
        registryId,
        title,
        suggestedByName,
        price: price ? parseFloat(price) : null,
        notes: notes || null,
      });
    } catch (err) {
      console.error("[email] Failed to send suggestion notification:", err);
    }
  });

  return { success: true };
}

export type CoverItemResult = { error: string } | { success: true; purchaseId: string; confirmationSkipped?: true };

/**
 * A guest gives an item the owners already bought by sending them its price in
 * Venmo, PayPal or Zelle, then saying so here. Nothing ships and paying takes
 * seconds, so there's no reservation or hold: the gift is saved as given
 * straight away. The guest's email has a link to undo it.
 */
export async function coverParentPurchasedItem(formData: FormData): Promise<CoverItemResult> {
  const supabase = await createClient();

  const itemId = formData.get("itemId") as string;
  const quantity = parseInt(formData.get("quantity") as string, 10) || 1;
  const buyerName = String(formData.get("buyerName") ?? "").trim();
  const buyerEmail = String(formData.get("buyerEmail") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();

  if (!isUuid(itemId)) return { error: "This item isn't on the registry anymore." };
  if (!buyerName || !buyerEmail) return { error: "Add your name and email." };
  if (quantity < 1) return { error: "Choose how many you're giving." };

  // Production's cover_parent_item doesn't check how many are left (008 never
  // ran there), so check here. Filtered by the item id.
  const [{ data: item }, { data: covers }] = await Promise.all([
    supabaseAdmin
      .from("registry_items")
      .select("quantity_needed, is_parent_purchased, guests_can_cover, marked_gifted")
      .eq("id", itemId)
      .single(),
    supabaseAdmin
      .from("purchases")
      .select("quantity")
      .eq("registry_item_id", itemId)
      .neq("status", "cancelled"),
  ]);
  if (!item) return { error: "This item isn't on the registry anymore." };
  if (!item.is_parent_purchased) return { error: "This item changed. Reload the page to see how to give it." };
  if (!canBeCovered(item)) return { error: "This item isn't open to gifts anymore." };
  const given = (covers ?? []).reduce((sum, p) => sum + (p.quantity || 1), 0);
  const available = item.quantity_needed - given;
  if (quantity > available) {
    return {
      error: available > 0 ? `Only ${available} left to gift.` : "Other guests have already given this.",
    };
  }

  // Ensure the gift giver has at least an anonymous session
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    await supabase.auth.signInAnonymously();
  }

  const { data: purchaseId, error } = await supabase.rpc("cover_parent_item", {
    p_item_id: itemId,
    p_buyer_name: buyerName,
    p_buyer_email: buyerEmail,
    p_quantity: quantity,
    p_message: message || null,
  });

  if (error || !purchaseId) {
    return { error: error?.message ?? "Couldn't save this gift. Try again." };
  }

  // Before the emails below, as in reserveItem.
  const givenOn = await giftListId(itemId, String(formData.get("listId") ?? "") || null).catch(() => null);
  await Promise.all([
    recordEventGuestOnGift(purchaseId, { itemId }, eventLinkFromForm(formData), buyerEmail),
    givenOn ? recordGiftList(purchaseId, givenOn) : null,
  ]);

  // cover_parent_item saves the gift as 'reserved', which for a gift with no
  // end date already counts as given. Mark it purchased so its status says so.
  const { error: confirmError } = await supabaseAdmin.rpc("confirm_registry_gift", {
    p_purchase_id: purchaseId,
  });
  if (confirmError) console.error("[gifts] Failed to mark a cover gift as purchased:", confirmError);
  track("gift_reserved", { guest: true }, { guest_signed_in: Boolean(user && !user.is_anonymous) });

  // The purchase id is what lets this guest see and undo their gift later.
  await addToMyGiftsCookie("items", itemId, purchaseId);

  const confirmation = await takeGiftConfirmation(purchaseId);
  after(async () => {
    try {
      await sendCoverGiftEmails(purchaseId, confirmation.allow);
    } catch (err) {
      console.error("[email] Failed to send cover gift emails:", err);
    }
  });

  const registryInfo = givenOn ? await getRegistryInfoForBuyer({ listId: givenOn }).catch(() => null) : null;
  if (registryInfo) revalidatePath(`/r/${registryInfo.slug}`);

  return { success: true, purchaseId, ...(confirmation.skipped ? { confirmationSkipped: true } : {}) };
}

/**
 * Adds a suggested item to the list it was suggested for. The database adds
 * the item and marks the suggestion in one step, so an error never leaves the
 * item on the list with the suggestion still waiting. Adding one that's
 * already added does nothing.
 */
export async function acceptSuggestion(formData: FormData) {
  const supabase = await createClient();
  const suggestionId = formData.get("suggestionId") as string;
  const registryId = formData.get("registryId") as string;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  // The id of the new item, or null when the suggestion was already added.
  const { data: itemId, error } = await supabase.rpc("accept_suggestion", { p_suggestion_id: suggestionId });
  if (error) return { error: error.message };

  if (itemId) {
    const { data: item } = await supabase
      .from("registry_items")
      .select("external_url, price")
      .eq("id", itemId)
      .maybeSingle();
    track(
      "item_added",
      { userId: user.id },
      {
        store: storeDomain(item?.external_url),
        has_photo: false,
        has_price: item?.price != null,
        count: 1,
        source: "suggestion",
        checklist_entry: null,
      },
    );
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

export async function acceptOffering(formData: FormData) {
  const supabase = await createClient();
  const suggestionId = formData.get("suggestionId") as string;
  const registryId = formData.get("registryId") as string;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { error } = await supabase
    .from("suggestions")
    .update({ status: "accepted" })
    .eq("id", suggestionId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

export async function declineSuggestion(formData: FormData) {
  const supabase = await createClient();
  const suggestionId = formData.get("suggestionId") as string;
  const registryId = formData.get("registryId") as string;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { error } = await supabase
    .from("suggestions")
    .update({ status: "declined" })
    .eq("id", suggestionId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

/**
 * Deletes a guest's suggestion for good, from the "…" menu on its card in the
 * Suggestions Inbox. Rarely needed: Decline is the usual answer. An item
 * already added from it stays on the list.
 */
export async function deleteSuggestion(formData: FormData) {
  const supabase = await createClient();
  const suggestionId = formData.get("suggestionId") as string;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  // The database has no delete rule for suggestions, so the delete runs with
  // the service role. Reading it first with the person's own session checks
  // that they manage its list: only managers can read a list's suggestions.
  const { data: suggestion } = await supabase
    .from("suggestions")
    .select("id, registry_id")
    .eq("id", suggestionId)
    .maybeSingle();
  if (!suggestion) return { error: "Suggestion not found" };

  const { error } = await supabaseAdmin.from("suggestions").delete().eq("id", suggestion.id);
  if (error) return { error: error.message };

  revalidatePath(`/dashboard/registry/${suggestion.registry_id}`);
  return { success: true };
}

// ============================================================================
// Manager & Invite Actions
// ============================================================================

export async function inviteManagerByEmail(registryId: string, email: string) {
  const { user, role, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const reservation = await reserveEmails(user.id, "manager_invite", 1);
  if (reservation.granted === 0) return { error: noEmailsMessage(reservation) };

  const token = crypto.randomBytes(24).toString("hex");

  const { error } = await supabaseAdmin.from("registry_invites").insert({
    registry_id: registryId,
    invited_by: user.id,
    email: email.toLowerCase().trim(),
    token,
    max_uses: 1,
  });

  if (error) {
    await settleEmails(reservation, 0);
    return { error: error.message };
  }

  // The email names the person who sent it, from their account, not who the
  // list is for: a list kept for a child would say the child invited them.
  const [{ data: registry }, inviterName] = await Promise.all([
    supabaseAdmin.from("registries").select("title").eq("id", registryId).single(),
    accountName(supabaseAdmin, user.id),
  ]);

  after(async () => {
    try {
      await sendManagerInvite({
        toEmail: email.toLowerCase().trim(),
        inviterName: inviterName || "Someone",
        registryTitle: registry?.title || "a registry",
        token,
      });
    } catch (err) {
      console.error("[email] Failed to send manager invite:", err);
    }
  });

  revalidatePath(`/dashboard/registry/${registryId}/settings`);
  return { success: true, ...(await photoAskFor(user.id)) };
}

export async function generateInviteLink(registryId: string, maxUses: number | null) {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  const token = crypto.randomBytes(24).toString("hex");

  const { error } = await supabaseAdmin.from("registry_invites").insert({
    registry_id: registryId,
    invited_by: user.id,
    token,
    max_uses: maxUses,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}/settings`);
  return { success: true, token, ...(await photoAskFor(user.id)) };
}

export async function acceptInvite(token: string) {
  // Guests who reserved a gift have an anonymous session. Managing a registry
  // takes an account they can sign back in to, so they're refused.
  const { user, supabase, error: accountError } = await requireAccount();
  if (accountError || !user) {
    return { error: "Sign in or create an account to accept this invitation." };
  }

  // The function adds the signed-in user (auth.uid()). p_user_id is ignored.
  const { data, error } = await supabase.rpc("accept_registry_invite", {
    p_token: token,
    p_user_id: user.id,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/dashboard");
  return { success: true, managerId: data };
}

export async function removeManager(registryId: string, managerId: string) {
  const { user, role, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  if (role !== "owner") {
    return { error: "Only the registry owner can remove managers" };
  }

  // Don't allow removing the owner
  const { data: target } = await supabaseAdmin
    .from("registry_managers")
    .select("role")
    .eq("id", managerId)
    .eq("registry_id", registryId)
    .single();

  if (!target) return { error: "Manager not found" };
  if (target.role === "owner") return { error: "Cannot remove the registry owner" };

  const { error } = await supabaseAdmin
    .from("registry_managers")
    .delete()
    .eq("id", managerId)
    .eq("registry_id", registryId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}/settings`);
  return { success: true };
}

export async function revokeInvite(inviteId: string, registryId: string) {
  const { user, role, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  if (role !== "owner") {
    return { error: "Only the registry owner can revoke invites" };
  }

  const { error } = await supabaseAdmin
    .from("registry_invites")
    .delete()
    .eq("id", inviteId)
    .eq("registry_id", registryId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}/settings`);
  return { success: true };
}

export async function listManagers(registryId: string) {
  const { error: authError } = await requireManager(registryId);
  if (authError) return { error: authError, managers: [] };

  const { data: managers } = await supabaseAdmin
    .from("registry_managers")
    .select("id, user_id, role, created_at")
    .eq("registry_id", registryId)
    .order("created_at");

  if (!managers) return { error: null, managers: [] };

  // Fetch profile and email info for each manager
  const enriched = await Promise.all(
    managers.map(async (m) => {
      const [{ data: profile }, { data: userData }] = await Promise.all([
        supabaseAdmin.from("profiles").select("full_name").eq("id", m.user_id).single(),
        supabaseAdmin.auth.admin.getUserById(m.user_id),
      ]);
      return {
        id: m.id,
        userId: m.user_id,
        role: m.role,
        name: profile?.full_name || "Unknown",
        email: userData?.user?.email || "",
        createdAt: m.created_at,
      };
    })
  );

  return { error: null, managers: enriched };
}

export async function listInvites(registryId: string) {
  const { error: authError } = await requireManager(registryId);
  if (authError) return { error: authError, invites: [] };

  const { data: invites } = await supabaseAdmin
    .from("registry_invites")
    .select("id, email, max_uses, use_count, expires_at, created_at")
    .eq("registry_id", registryId)
    .order("created_at", { ascending: false });

  return { error: null, invites: invites || [] };
}

/**
 * Sets or clears the registry's photo, which the public registry page shows
 * in its header. The browser uploads the file first (uploadRegistryPhoto) and
 * passes its URL here.
 */
export async function updateRegistryPhoto(registryId: string, photoUrl: string | null) {
  const { user, error: authError } = await requireManager(registryId);
  if (authError || !user) return { error: authError || "Not authenticated" };

  // Only photos in this registry's upload folder, so the header can't be
  // pointed at any image on the web.
  if (photoUrl !== null && !photoUrl.startsWith(registryPhotoUrlPrefix(registryId))) {
    return { error: "That photo wasn't uploaded to this registry. Upload it again." };
  }

  const supabase = await createClient();
  const { data: saved } = await supabase.from("registries").select("photo_url").eq("id", registryId).maybeSingle();
  const refused = await refusedNewPhotoError(photoUrl, saved?.photo_url as string | null | undefined);
  if (refused) return { error: refused };

  const { error } = await supabase
    .from("registries")
    .update({ photo_url: photoUrl })
    .eq("id", registryId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}
