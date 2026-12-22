// A list's settings: its details, sharing, photo, payments, store registries,
// categories, groups and managers. Each change runs the website's own server
// action (src/lib/actions/registry.ts and friends), so the rules and emails
// are the website's. The settings screen reads the list from useRegistry.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { RegistryDeletionSummary } from "@shared/delete-confirmation";
import type { GiftProfile } from "@shared/gift-profile";
import { GIFT_HOLD_SETTING, type GiftVisibility, type GiftVisibilityState } from "@shared/gifts";
import type { ListVisibility, ProfileAudience } from "@shared/list-access";
import type { RetailerRegistry } from "@shared/retailers";

import { act, form, runAction } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { keys } from "@/lib/data";
import { demo, DEMO_USER_ID, isDemo } from "@/lib/demo";
import { profileAudienceColumns, visibilityColumns } from "@shared/list-access";

/** Runs a settings change, then reloads the list, for managers and as guests see it, and the home screen. */
function useSettingsChange<V, R = unknown>(registryId: string, run: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.registry(registryId) }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["settings", registryId] }),
        // The list as guests see it, which may be open under this screen ("Edit list").
        queryClient.invalidateQueries({ queryKey: ["public-list"] }),
      ]),
  });
}

/** Some of a list's details. Only the fields given are saved. */
export interface ListDetailsChange {
  title?: string;
  honoreeNames?: string;
  description?: string;
  /** YYYY-MM-DD, or null for no date. */
  eventDate?: string | null;
}

/**
 * Saves the Details screen (updateListDetails): its text fields together with
 * one Save, or the date on its own when it's picked.
 */
export function useSaveListDetails(registryId: string) {
  return useSettingsChange(registryId, async (change: ListDetailsChange) => {
    if (isDemo()) {
      const patch: Record<string, unknown> = {};
      if (change.title !== undefined) patch.title = change.title.trim();
      if (change.honoreeNames !== undefined) patch.honoree_names = change.honoreeNames.trim() || null;
      if (change.description !== undefined) patch.description = change.description.trim() || null;
      if (change.eventDate !== undefined) patch.event_date = change.eventDate;
      return demo.updateRegistry(registryId, patch);
    }
    await act("registry.updateListDetails", registryId, change);
  });
}

/**
 * Who can open the list, and who sees it on the owner's profile
 * (updateListSharing, which the website's Share panel and Settings page use
 * too). Each saves as soon as it's picked. Only the owner's profile choice
 * is saved.
 */
export function useSaveListSharing(registryId: string) {
  return useSettingsChange(registryId, async (change: { visibility: ListVisibility; profileAudience?: ProfileAudience }) => {
    if (isDemo()) {
      return demo.updateRegistry(registryId, {
        ...visibilityColumns(change.visibility),
        ...(change.visibility === "private"
          ? { listed_on_profile: false }
          : change.profileAudience
            ? profileAudienceColumns(change.profileAudience, change.visibility)
            : {}),
      });
    }
    await act("registry.updateListSharing", registryId, change);
  });
}

/** The list's photo, saved as soon as it's uploaded or removed. */
export function useSaveListPhoto(registryId: string) {
  return useSettingsChange(registryId, async (url: string | null) => {
    if (isDemo()) return demo.updateRegistry(registryId, { photo_url: url });
    await act("registry.updateRegistryPhoto", registryId, url);
  });
}

/** "Turn off this link and get a new one". */
export function useReplaceLink(registryId: string) {
  return useSettingsChange(registryId, async () => {
    if (isDemo()) throw new Error("The demo's link can't change.");
    return act<{ slug: string }>("registry.replaceRegistryLink", registryId);
  });
}

/** "Hide what's been reserved from me" and "I manage this list for someone else". Only the owner can change them. */
export function useSaveReservationPrivacy(registryId: string) {
  return useSettingsChange(registryId, async (input: { hide: boolean; forChild: boolean }) => {
    if (isDemo()) {
      return demo.updateSettings(registryId, {
        hide_reservations: input.hide,
        hide_reservations_source: "owner",
        for_child: input.forChild,
      });
    }
    await act("registry.updateReservationPrivacy", registryId, input);
  });
}

/**
 * How much the owner sees of what's been reserved, and any event holding the
 * list at hidden, as the website's Settings page loads it
 * (giftVisibility.loadGiftVisibility). Null in the demo and from older servers.
 */
export function useGiftVisibility(registryId: string) {
  const { userId } = useSession();
  return useQuery({
    queryKey: ["settings", registryId, "gift-visibility"],
    queryFn: async () => {
      if (isDemo()) return null;
      try {
        return (await act<{ state?: GiftVisibilityState }>("giftVisibility.loadGiftVisibility", registryId)).state ?? null;
      } catch {
        return null;
      }
    },
    enabled: Boolean(userId),
  });
}

/**
 * Saves how much the owner sees (giftVisibility.setGiftVisibility). While an
 * event holds the list, seeing more than "Hidden" needs `confirmed`, after
 * the warning; without it the answer is `needsConfirm`.
 */
export function useSetGiftVisibility(registryId: string) {
  return useSettingsChange(registryId, async ({ level, confirmed }: { level: GiftVisibility; confirmed?: boolean }) => {
    if (isDemo()) {
      await demo.updateSettings(registryId, { gift_visibility: level, hide_reservations: level !== "full" });
      return { success: true as const };
    }
    return act<{ success?: true; needsConfirm?: true }>("giftVisibility.setGiftVisibility", registryId, level, { confirmed });
  });
}

/** How long a reservation on the list holds an item, in hours. Any manager can change it. */
export function useSaveGiftHold(registryId: string) {
  return useSettingsChange(registryId, async (hours: number) => {
    if (isDemo()) return demo.updateSettings(registryId, { [GIFT_HOLD_SETTING]: hours });
    await act("registry.setGiftHold", registryId, hours);
  });
}

/** A child's gift profile on their list. */
export function useSaveListGiftProfile(registryId: string) {
  return useSettingsChange(registryId, async (profile: GiftProfile) => {
    if (isDemo()) return demo.updateSettings(registryId, { gift_profile: profile });
    await act("giftProfile.saveListGiftProfile", registryId, profile);
  });
}

export function useRenameCategory(registryId: string) {
  return useSettingsChange(registryId, async ({ categoryId, name }: { categoryId: string; name: string }) => {
    if (isDemo()) return demo.renameCategory(registryId, categoryId, name.trim());
    await act("registry.updateCategory", categoryId, registryId, name.trim());
  });
}

export function useDeleteCategory(registryId: string) {
  return useSettingsChange(registryId, async (categoryId: string) => {
    if (isDemo()) return demo.deleteCategory(registryId, categoryId);
    await act("registry.deleteCategory", categoryId, registryId);
  });
}

/** Sales tax: the zip code and whether to add estimated sales tax. */
export function useSaveLocation(registryId: string) {
  return useSettingsChange(registryId, async (input: { zipCode: string; taxEnabled: boolean }) => {
    if (isDemo()) return demo.updateSettings(registryId, { zip_code: input.zipCode.trim() || undefined, tax_enabled: input.taxEnabled });
    await act("registry.updateZipCode", registryId, form({ zipCode: input.zipCode.trim(), taxEnabled: String(input.taxEnabled) }));
  });
}

export function useSavePaymentMethods(registryId: string) {
  return useSettingsChange(registryId, async (input: { venmo: string; paypal: string; zelle: string }) => {
    if (isDemo()) return demo.updateSettings(registryId, { payment_methods: input });
    await act("registry.updatePaymentMethods", registryId, form(input));
  });
}

export function useSaveShippingAddress(registryId: string) {
  return useSettingsChange(registryId, async (address: string) => {
    if (isDemo()) return demo.updateSettings(registryId, { shipping_address: address.trim() || undefined });
    await act("registry.updateShippingAddress", registryId, address);
  });
}

/** "Your store registries": the server checks each link belongs to its store. */
export function useSaveStoreRegistries(registryId: string) {
  return useSettingsChange(registryId, async (registries: RetailerRegistry[]) => {
    if (isDemo()) return demo.updateSettings(registryId, { retailer_registries: registries });
    await act("registry.updateRetailerRegistries", registryId, registries);
  });
}

/** Deletes the list. Only its owner can. */
export function useDeleteList(registryId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (isDemo()) return demo.deleteRegistry(registryId);
      // The website goes back to the dashboard afterwards.
      await runAction("registry.deleteRegistry", registryId);
    },
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: keys.registry(registryId) });
      return queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

/** What deleting the list would do, counted by the website's server. */
export async function loadRegistryDeletionSummary(registryId: string): Promise<RegistryDeletionSummary> {
  if (isDemo()) return demo.registryDeletionSummary(registryId);
  const { result } = await runAction<{ summary: RegistryDeletionSummary }>("registry.getRegistryDeletionSummary", registryId);
  return result.summary;
}

// ---------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------

export interface GroupChoice {
  id: string;
  name: string;
  memberCount?: number;
}

/** The owner's groups, and which ones the list is shared with. */
export function useGroupChoices(registryId: string, enabled: boolean) {
  const { userId } = useSession();
  return useQuery({
    queryKey: ["settings", registryId, "groups"],
    enabled: enabled && Boolean(userId) && userId !== DEMO_USER_ID,
    queryFn: () => act<{ groups: GroupChoice[]; sharedWith: string[] }>("groups.getRegistryGroupChoices", registryId),
  });
}

export function useSaveGroups(registryId: string) {
  return useSettingsChange(registryId, async (groupIds: string[]) => {
    await act("groups.setRegistryGroups", registryId, groupIds);
  });
}

// ---------------------------------------------------------------------------
// Managers
// ---------------------------------------------------------------------------

export interface Manager {
  id: string;
  userId: string;
  role: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface Invite {
  id: string;
  email: string | null;
  max_uses: number | null;
  use_count: number;
  expires_at: string;
  created_at: string;
}

/** Who helps manage the list, and the invites still open. */
export function useManagers(registryId: string) {
  const { userId } = useSession();
  return useQuery({
    queryKey: ["settings", registryId, "managers"],
    enabled: Boolean(userId),
    queryFn: async (): Promise<{ managers: Manager[]; invites: Invite[] }> => {
      if (isDemo()) {
        return {
          managers: [
            { id: "demo-manager", userId: DEMO_USER_ID, role: "owner", name: "Remi & Max", email: "", createdAt: new Date().toISOString() },
          ],
          invites: [],
        };
      }
      const [managers, invites] = await Promise.all([
        act<{ managers: Manager[] }>("registry.listManagers", registryId),
        act<{ invites: Invite[] }>("registry.listInvites", registryId),
      ]);
      return { managers: managers.managers ?? [], invites: invites.invites ?? [] };
    },
  });
}

function demoRefuses(): never {
  throw new Error("The demo can't invite anyone. Make an account to share a list.");
}

/** "Send invite": emails someone a link to help manage the list. */
export function useInviteManager(registryId: string) {
  return useSettingsChange(registryId, async (email: string) => {
    if (isDemo()) demoRefuses();
    return act("registry.inviteManagerByEmail", registryId, email.trim());
  });
}

/** An invite link, for 1, 5 or 10 people, or anyone with it. */
export function useGenerateInviteLink(registryId: string) {
  return useSettingsChange(registryId, async (maxUses: number | null) => {
    if (isDemo()) demoRefuses();
    return act<{ token: string }>("registry.generateInviteLink", registryId, maxUses);
  });
}

export function useRemoveManager(registryId: string) {
  return useSettingsChange(registryId, async (managerId: string) => {
    await act("registry.removeManager", registryId, managerId);
  });
}

export function useRevokeInvite(registryId: string) {
  return useSettingsChange(registryId, async (inviteId: string) => {
    await act("registry.revokeInvite", inviteId, registryId);
  });
}
