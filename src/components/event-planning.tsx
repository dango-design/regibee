"use client";

// The Planning tab on an event's real host page: the panel
// (src/components/event-planning-panel.tsx) with saving, the event's hosts
// and guests, and its links to the rest of the page. A supply or a to-do that
// asks guests shows its row of the sign-up sheet. A picked place goes on the
// invitation through the page's settings, which then ask whether to tell
// guests. The theme can put a matching design on the invitation.

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ListChecks } from "lucide-react";
import { toast } from "sonner";
import { EventPlanningPanel } from "@/components/event-planning-panel";
import { useEventSettings } from "@/components/setting-rows";
import { putSceneOnInvitation, saveEventPlan, showPlanningTab } from "@/lib/actions/event-planning";
import { MAY_HAVE_SAVED, answerFrom } from "@/lib/action-answer";
import { eventDesign } from "@/lib/event-design";
import { guestKey, headcount, hostKey, type EventPlanPage, type PlanChange, type VenueOption } from "@/lib/event-planning";
import type { EventDetails, EventGuest } from "@/lib/events";
import { removalNotice, type HostSignupRow } from "@/lib/signups";
import { uploadEventImage } from "@/lib/upload-event-image";

/** Today's date where the host is, YYYY-MM-DD. */
const localToday = () => new Date().toLocaleDateString("en-CA");

export function EventPlanning({
  event,
  page,
  hosts,
  viewerId,
  guests,
  signupRows,
  canEdit,
  today: fixedToday,
}: {
  event: EventDetails;
  page: EventPlanPage;
  hosts: { userId: string }[];
  viewerId: string;
  guests: Pick<EventGuest, "id" | "name" | "rsvp_status" | "party_size" | "kids_count">[];
  signupRows: HostSignupRow[];
  /** False for a host who can't edit the event, and for the support team. */
  canEdit: boolean;
  /** Stories pass a fixed date. */
  today?: string;
}) {
  const router = useRouter();
  const settings = useEventSettings();
  // The server's date first, so the first draw matches it, then the host's own.
  const [today, setToday] = useState(() => fixedToday ?? new Date().toISOString().slice(0, 10));
  useEffect(() => {
    if (!fixedToday) setToday(localToday());
  }, [fixedToday]);

  const eventId = event.id;
  const save = useCallback((changes: PlanChange[]) => saveEventPlan(eventId, changes), [eventId]);
  const reload = useCallback(() => router.refresh(), [router]);
  const uploadPicture = useCallback((file: File) => uploadEventImage(eventId, file), [eventId]);

  const saveSettings = settings.save;
  const putPlace = useCallback(
    async (venue: VenueOption) => {
      // Typed, not picked from Google's suggestions, so it has no map place of its own.
      const error = await saveSettings({ locationName: venue.name, locationAddress: venue.address, locationPlaceId: "" });
      if (error) toast.error(error);
      else toast.success(`${venue.name} is on the invitation`);
    },
    [saveSettings],
  );
  const applyScene = useCallback(
    async (scene: string) => {
      const result = await answerFrom(putSceneOnInvitation(eventId, scene));
      if (result.error) toast.error(result.error);
      else toast.success("The design is on the invitation");
    },
    [eventId],
  );

  const hostKeys = useMemo(() => hosts.map((host) => hostKey(host.userId)), [hosts]);
  const guestChoices = useMemo(
    () => guests.map((guest) => ({ key: guestKey(guest.id), name: page.people[guestKey(guest.id)] ?? guest.name })),
    [guests, page.people],
  );
  const count = useMemo(() => headcount(guests), [guests]);
  const rows = useMemo(
    () =>
      signupRows.map((row) => ({
        id: row.id,
        label: row.label,
        needed: row.needed,
        names: row.claims.map((claim) => claim.name),
        removal: removalNotice(row.claims),
      })),
    [signupRows],
  );
  // The place as the page shows it now, with a change that was just saved.
  const shownEvent = settings.shown(event);
  const eventPlace = useMemo(
    () => ({ name: shownEvent.location_name, address: shownEvent.location_address }),
    [shownEvent.location_name, shownEvent.location_address],
  );

  return (
    <EventPlanningPanel
      plan={page.plan}
      save={save}
      reload={reload}
      canEdit={canEdit}
      people={page.people}
      hosts={hostKeys}
      me={hostKey(viewerId)}
      guests={guestChoices}
      count={count}
      today={today}
      startTime={event.start_time ? event.start_time.slice(0, 5) : null}
      signupRows={rows}
      games={event.event_type === "baby_shower"}
      eventPlace={eventPlace}
      onPutPlace={putPlace}
      sceneInUse={eventDesign(event.design).scene || null}
      onUseScene={applyScene}
      uploadPicture={uploadPicture}
    />
  );
}

/** "Start planning" on the Overview, for an event with no plan yet. It gives the page its Planning tab. */
export function PlanStarter({ eventId }: { eventId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    const result = await answerFrom(showPlanningTab(eventId, true), MAY_HAVE_SAVED);
    if (result.error) {
      setBusy(false);
      toast.error(result.error);
      return;
    }
    router.push(`${pathname}?tab=planning`);
  };
  // A small link, like the others beside it: many events need no plan.
  return (
    <button
      type="button"
      disabled={busy}
      onClick={start}
      className="inline-flex cursor-pointer items-center gap-1.5 self-start text-sm font-medium text-tertiary hover:text-primary disabled:opacity-60 max-sm:min-h-11"
    >
      <ListChecks aria-hidden="true" className="size-4" />
      {busy ? "Starting…" : "Start planning"}
    </button>
  );
}
