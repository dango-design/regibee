// Events, groups and "Start something new": what the website's pages load
// (src/lib/events-page.ts on the website), and its server actions
// (src/lib/actions/events.ts, event-messages.ts, signups.ts, groups.ts).
// Everything about events runs on the website's server: the tables are only
// reachable there, and invitations, reminders and name draws send emails.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  EventFormData,
  EventPageData,
  EventsTabData,
  GroupPageData,
  PlanPickerData,
} from "@shared/events-page-types";
import type { InvitationPageData } from "@shared/invitation-page-types";

import { isGuestAction } from "@shared/app-guest-calls";
import type { PlacePick, PlaceSuggestion } from "@shared/place-search";

import { ApiError, loadPage, runAction } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { DEMO_NOT_SAVED } from "@/lib/demo";

export const eventKeys = {
  tab: (userId: string) => ["events", "tab", userId] as const,
  event: (eventId: string) => ["events", "event", eventId] as const,
  form: (eventId: string) => ["events", "form", eventId] as const,
  planPicker: (userId: string) => ["events", "plan-picker", userId] as const,
  group: (groupId: string) => ["events", "group", groupId] as const,
  invitation: (slug: string, token: string | null, accountId: string, mine = false) =>
    ["events", "invitation", slug, token ?? "", accountId, ...(mine ? ["mine"] : [])] as const,
};

/** The demo shows events, but saves no change to them. */
export function eventsInDemo(): never {
  throw new ApiError(DEMO_NOT_SAVED);
}

/**
 * The loaders the demo has its own copy of, from the website demo's sample
 * events (src/lib/demo-app-loaders.ts on the website). The demo has no
 * form, plan picker or groups.
 */
const DEMO_LOADERS: Record<string, string> = { eventsTab: "demoEventsTab", eventPage: "demoEventPage" };

function usePageOptions<T>(key: readonly unknown[], loader: string, args: unknown[]) {
  const { userId, demo } = useSession();
  const demoLoader = demo ? DEMO_LOADERS[loader] : undefined;
  return {
    // The demo's events are kept apart, so a real account never sees them.
    queryKey: demoLoader ? ["events", "demo", ...key] : key,
    // The invitation is a guest page, which works signed out and in the demo
    // too (src/lib/api.ts). The rest need an account, or are the demo's.
    enabled: loader === "invitationPage" || Boolean(demoLoader) || (Boolean(userId) && !demo),
    queryFn: async () => {
      const data = await loadPage<T>(demoLoader ?? loader, ...args);
      if (!data) throw new ApiError("This is gone, or you can't open it anymore.");
      return data;
    },
  };
}

function usePage<T>(key: readonly unknown[], loader: string, ...args: unknown[]) {
  return useQuery(usePageOptions<T>(key, loader, args));
}

export function useEventsTab() {
  const { userId } = useSession();
  return usePage<EventsTabData>(eventKeys.tab(userId), "eventsTab");
}

export function useEventPage(eventId: string) {
  return usePage<EventPageData>(eventKeys.event(eventId), "eventPage", eventId);
}

/**
 * The event form's choices; for an event being edited, its details too. It
 * loads every time the form opens: the form doesn't start from a saved copy.
 */
export function useEventForm(eventId?: string | null) {
  const options = usePageOptions<EventFormData>(eventKeys.form(eventId ?? "new"), "eventForm", [eventId ?? null]);
  return useQuery({ ...options, refetchOnMount: "always" });
}

export function usePlanPicker() {
  const { userId } = useSession();
  return usePage<PlanPickerData>(eventKeys.planPicker(userId), "planPicker");
}

export function useGroupPage(groupId: string) {
  return usePage<GroupPageData>(eventKeys.group(groupId), "groupPage", groupId);
}

/**
 * An event's invitation, as a guest sees it: what the website's /e/<slug>
 * loads (src/lib/invitation-page.ts on the website). `token` is the guest's
 * own RSVP token from their link, or null for the plain event link. Signed
 * out, it's what the website shows a visitor with no account.
 *
 * Someone who replies from the plain event link gets their own token, which is
 * a page of its own here. The plain one stays up until theirs has loaded, so
 * the screen keeps its place and the host's reply effect can play. A guest's
 * own page never stays up for another token, or for none ("Not you?").
 *
 * With no token, the website finds the signed-in account's own invitation,
 * or shows the plain one when it has none. `mine` marks a tap on a
 * notification, which servers from before the plain link did this needed.
 */
export function useInvitationPage(slug: string, token: string | null, mine = false) {
  const { session } = useSession();
  const accountId = session?.user.id ?? "";
  const own = mine && !token;
  const plain = [false, true].map((m) => eventKeys.invitation(slug, null, accountId, m).join("/"));
  return useQuery({
    ...usePageOptions<InvitationPageData>(
      eventKeys.invitation(slug, token, accountId, own),
      "invitationPage",
      own ? [slug, null, true] : [slug, token],
    ),
    placeholderData: (before, query) =>
      token && before && !before.guestToken && plain.includes(query?.queryKey.join("/") ?? "") ? before : undefined,
  });
}

/**
 * Runs one of the website's event, sign-up or group actions, then reloads
 * everything about events, lists and the home screen, since one change can
 * show in several places (a draw hides gifts on lists, a group shares lists).
 */
export function useEventAction<R = unknown>() {
  const queryClient = useQueryClient();
  const { demo } = useSession();
  return useMutation({
    mutationFn: async ({ action, args }: { action: string; args: unknown[] }) => {
      // An RSVP is a guest's, on someone else's real event, so it goes
      // through in the demo too, as it does signed out.
      if (demo && !isGuestAction(action)) eventsInDemo();
      return runAction<R>(action, ...args);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["registry"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["following"] }),
      ]),
  });
}

/** One action, for the many small buttons on an event's page. Throws the website's error. */
export function useRunEventAction() {
  const mutation = useEventAction();
  return {
    run: <R = unknown>(action: string, ...args: unknown[]) =>
      mutation.mutateAsync({ action, args }).then((outcome) => outcome.result as R),
    isPending: mutation.isPending,
  };
}

/** The id at the end of a page the website would go to, such as /dashboard/events/<id>. */
export function idFromPath(path: string | undefined | null, prefix: string): string | null {
  return path?.startsWith(prefix) ? path.slice(prefix.length).split(/[/?#]/)[0] || null : null;
}

/**
 * Places that match what the host typed in the event form's Place or Address
 * field (src/lib/place-search.ts on the website). `off` means the website has
 * no Google key, so the form stops asking.
 */
export async function suggestPlaces(text: string, session: string): Promise<{ suggestions: PlaceSuggestion[]; off: boolean }> {
  const { result } = await runAction<{ suggestions: PlaceSuggestion[]; off?: boolean }>("places.suggestPlaces", text, session);
  return { suggestions: result?.suggestions ?? [], off: Boolean(result?.off) };
}

/** What picking a suggestion fills in, or null when Google didn't answer. */
export async function pickPlace(suggestion: PlaceSuggestion, session: string): Promise<PlacePick | null> {
  const { result } = await runAction<{ pick: PlacePick | null }>("places.pickPlace", suggestion, session);
  return result?.pick ?? null;
}
