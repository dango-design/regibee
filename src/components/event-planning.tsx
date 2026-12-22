"use client";

// The Planning tab on an event's real host page: the panel
// (src/components/event-planning-panel.tsx) with saving, the event's hosts
// and guests, and its links to the rest of the page. A supply or a to-do that
// asks guests shows its row of the sign-up sheet. A picked place goes on the
// invitation through the page's settings, which then ask whether to tell
// guests. The theme can put a matching design on the invitation.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EventPlanningPanel } from "@/components/event-planning-panel";
import { useOpenEventTab } from "@/components/event-tabs";
import { useEventSettings } from "@/components/setting-rows";
import { putSceneOnInvitation, saveEventPlan, showPlanningTab } from "@/lib/actions/event-planning";
import { MAY_HAVE_SAVED, answerFrom } from "@/lib/action-answer";
import { eventDesign } from "@/lib/event-design";
import { guestKey, headcount, hostKey, isAnythingPlanned, type EventPlan, type EventPlanPage, type PlanChange, type VenueOption } from "@/lib/event-planning";
import { formatEventDate, formatEventTime, type EventDetails, type EventGuest } from "@/lib/events";
import { readyPlanSetup, type ListOwnedBy } from "@/lib/ready-plans";
import { removalNotice, type HostSignupRow } from "@/lib/signups";
import { uploadEventImage } from "@/lib/upload-event-image";

/** Today's date where the host is, YYYY-MM-DD. */
const localToday = () => new Date().toLocaleDateString("en-CA");

/** "Saturday, May 2, 2026 · 2 – 5 PM PDT", or null with no date yet. */
export function eventWhen(event: Pick<EventDetails, "event_date" | "start_time" | "end_time" | "time_zone">): string | null {
  return event.event_date ? [formatEventDate(event.event_date), formatEventTime(event)].filter(Boolean).join(" · ") : null;
}

export function EventPlanning({
  event,
  page,
  hosts,
  viewerId,
  guests,
  signupRows,
  registries,
  canEdit,
  canChangeInvitation,
  canShare,
  today: fixedToday,
}: {
  event: EventDetails;
  page: EventPlanPage;
  hosts: { userId: string; name: string; isOwner: boolean }[];
  viewerId: string;
  guests: Pick<EventGuest, "id" | "name" | "rsvp_status" | "party_size" | "kids_count" | "invited_at">[];
  signupRows: HostSignupRow[];
  /** The lists on the invitation. */
  registries: { ownedBy?: ListOwnedBy }[];
  /** False for a host who can't change the plan, and for the support team. */
  canEdit: boolean;
  /** False for a host who can plan but not edit the event: the plan can't put a place or a scene on the invitation. */
  canChangeInvitation: boolean;
  /** False for the support team. */
  canShare: boolean;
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

  // For the "Planning tab" switch on Settings, which says whether a plan is saved.
  const { plannedOnTab } = settings;
  const onShown = useCallback(
    (plan: EventPlan) => {
      plannedOnTab.current = isAnythingPlanned(plan);
    },
    [plannedOnTab],
  );
  useEffect(
    () => () => {
      plannedOnTab.current = null;
    },
    [plannedOnTab],
  );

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

  const readySetup = useMemo(() => readyPlanSetup(shownEvent, guests, registries, hosts), [shownEvent, guests, registries, hosts]);

  return (
    <EventPlanningPanel
      plan={page.plan}
      save={save}
      reload={reload}
      onShown={onShown}
      canEdit={canEdit}
      people={page.people}
      hosts={hostKeys}
      me={hostKey(viewerId)}
      guests={guestChoices}
      count={count}
      today={today}
      eventDate={shownEvent.event_date}
      startTime={shownEvent.start_time ? shownEvent.start_time.slice(0, 5) : null}
      endTime={shownEvent.end_time ? shownEvent.end_time.slice(0, 5) : null}
      signupRows={rows}
      eventName={shownEvent.title}
      eventWhen={eventWhen(shownEvent)}
      canShare={canShare}
      readySetup={readySetup}
      eventPlace={eventPlace}
      onPutPlace={canChangeInvitation ? putPlace : null}
      sceneInUse={eventDesign(event.design).scene || null}
      onUseScene={canChangeInvitation ? applyScene : null}
      uploadPicture={uploadPicture}
    />
  );
}

/**
 * The Overview's card for an event with a ready-made plan, until a host starts
 * the plan. "See the plan" starts it, which takes the card away, and opens the
 * Planning tab.
 */
export function PlanStarter({ eventId, readyTitle }: { eventId: string; readyTitle: string }) {
  const openTab = useOpenEventTab();
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    const result = await answerFrom(showPlanningTab(eventId, true), MAY_HAVE_SAVED);
    if (result.error) {
      setBusy(false);
      toast.error(result.error);
      return;
    }
    setBusy(false);
    // The plan starts right under the event's tabs, so its first question is in view.
    openTab("planning", "event-tabs");
  };
  return <ReadyPlanCard title={readyTitle} busy={busy} onStart={start} />;
}

/** The Overview's card for a ready-made plan. */
export function ReadyPlanCard({ title, busy = false, onStart }: { title: string; busy?: boolean; onStart: () => void }) {
  return (
    <Card className="gap-0 py-0">
      <CardContent className="flex flex-col items-start gap-3 p-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-primary">{title}</h2>
          <p className="text-sm text-secondary">To-dos with dates, the day&apos;s schedule, a menu, activities and a shopping list. Change what you like.</p>
        </div>
        <Button disabled={busy} onClick={onStart}>
          <span className="inline-flex items-center gap-1.5">
            {busy ? "Opening…" : "See the plan"}
            <ArrowRight aria-hidden="true" className="size-4" />
          </span>
        </Button>
      </CardContent>
    </Card>
  );
}
