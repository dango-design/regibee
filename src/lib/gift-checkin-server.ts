import { supabaseAdmin } from "@/lib/supabase-admin";
import { getEventsForReveal, getGiftsRevealedThrough } from "@/lib/events-server";
import { readReservationPrivacy, reservationsHiddenFrom } from "@/lib/gifts";
import { parseGiftProfile } from "@/lib/gift-profile";
import { CHECK_IN_SETTING, checkInDue, type BirthdayMonthDay, type CheckInState } from "@/lib/gift-checkin";
import { nextReveal } from "@/lib/reveal";

// Whether a list's owner is due the gift check-in (src/lib/gift-checkin.ts),
// for the list's page and Home. Server code only.

/** The columns of a registry this needs. */
export interface CheckInRegistry {
  id: string;
  owner_id: string;
  settings: unknown;
  created_at: string;
}

/** The owner's birthday from their gift profile, or null. */
export async function ownerBirthday(ownerId: string): Promise<BirthdayMonthDay | null> {
  const { data } = await supabaseAdmin.from("profiles").select("gift_profile").eq("id", ownerId).maybeSingle();
  return parseGiftProfile(data?.gift_profile).birthday ?? null;
}

/** Everything checkInDue needs for one list, as its owner sees it. */
export async function checkInState(
  registry: CheckInRegistry,
  viewerId: string,
  birthday?: BirthdayMonthDay | null,
  now: Date = new Date(),
): Promise<CheckInState> {
  const hides = reservationsHiddenFrom(registry, viewerId);
  const settings = (registry.settings && typeof registry.settings === "object" ? registry.settings : {}) as Record<string, unknown>;
  const answered = settings[CHECK_IN_SETTING];
  const base: CheckInState = {
    hides,
    hiddenSince: readReservationPrivacy(registry.settings).hidden_since ?? registry.created_at,
    lastRevealAt: null,
    answeredAt: typeof answered === "string" ? answered : null,
    revealComing: false,
    birthday: null,
  };
  if (!hides) return base;
  const [lastRevealAt, events, ownBirthday] = await Promise.all([
    getGiftsRevealedThrough(registry.id),
    getEventsForReveal(registry.id),
    birthday === undefined ? ownerBirthday(registry.owner_id) : Promise.resolve(birthday),
  ]);
  return {
    ...base,
    lastRevealAt,
    // An event holding the list, even one with no date yet, keeps its gifts for later.
    revealComing: nextReveal(events, now) !== null || Boolean(readReservationPrivacy(registry.settings).event_hold),
    birthday: ownBirthday,
  };
}

/** Whether the owner looking at this list should be asked now. */
export async function isCheckInDue(registry: CheckInRegistry, viewerId: string, now: Date = new Date()): Promise<boolean> {
  if (!reservationsHiddenFrom(registry, viewerId)) return false;
  return checkInDue(await checkInState(registry, viewerId, undefined, now), now);
}

/**
 * The lists among these, owned by the viewer, whose check-in is due, for
 * Home's "Needs you". Reads the birthday once.
 */
export async function dueCheckIns(
  registries: (CheckInRegistry & { title: string })[],
  viewerId: string,
  now: Date = new Date(),
): Promise<{ listId: string; listTitle: string }[]> {
  const hiding = registries.filter((registry) => reservationsHiddenFrom(registry, viewerId));
  if (hiding.length === 0) return [];
  const birthday = await ownerBirthday(viewerId);
  const due = await Promise.all(
    hiding.map(async (registry) => checkInDue(await checkInState(registry, viewerId, birthday, now), now)),
  );
  return hiding.filter((_, index) => due[index]).map((registry) => ({ listId: registry.id, listTitle: registry.title }));
}
