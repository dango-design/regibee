"use client";

// The Planning tab on an event's real host page: the panel
// (src/components/event-planning-panel.tsx) with saving, the event's hosts
// and guests, and its links to the rest of the page. A supply or a to-do that
// asks guests shows its row of the sign-up sheet. A picked place goes on the
// invitation through the page's settings, which then ask whether to tell
// guests. The theme can put a matching design on the invitation.

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, ListChecks } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EventPlanningPanel, type ReadySetup } from "@/components/event-planning-panel";
import { useEventSettings } from "@/components/setting-rows";
import { putSceneOnInvitation, saveEventPlan, showPlanningTab } from "@/lib/actions/event-planning";
import { MAY_HAVE_SAVED, answerFrom } from "@/lib/action-answer";
import { eventDesign } from "@/lib/event-design";
import { guestKey, headcount, hostKey, type EventPlanPage, type PlanChange, type VenueOption } from "@/lib/event-planning";
import { formatEventDate, formatEventTime, type EventDetails, type EventGuest } from "@/lib/events";
import { readyPlanFor } from "@/lib/ready-plans";
import { storedQuestions } from "@/lib/rsvp-questions";
import { removalNotice, type HostSignupRow } from "@/lib/signups";
import { uploadEventImage } from "@/lib/upload-event-image";

/** Today's date where the host is, YYYY-MM-DD. */
const localToday = () => new Date().toLocaleDateString("en-CA");

/** "Saturday, May 2, 2026 · 2 – 5 PM PDT", or null with no date yet. */
export function eventWhen(event: Pick<EventDetails, "event_date" | "start_time" | "end_time" | "time_zone">): string | null {
  return event.event_date ? [formatEventDate(event.event_date), formatEventTime(event)].filter(Boolean).join(" · ") : null;
}

/** What the event's ready-made plan goes by, or null for a kind of event without one. */
export function readyPlanSetup(
  event: Pick<EventDetails, "event_type" | "title" | "event_date" | "start_time" | "end_time" | "location_name" | "gift_note" | "rsvp_questions">,
  guests: Pick<EventGuest, "invited_at">[],
  hasRegistry: boolean,
): ReadySetup | null {
  if (!readyPlanFor(event.event_type)) return null;
  const at = (time: string | null) => (time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) : null);
  const [from, to] = [at(event.start_time), at(event.end_time)];
  return {
    eventType: event.event_type,
    title: event.title,
    facts: {
      date: Boolean(event.event_date),
      place: Boolean(event.location_name),
      guests: guests.length > 0,
      invited: guests.some((guest) => guest.invited_at),
      gifts: hasRegistry || Boolean(event.gift_note),
      diet: storedQuestions(event.rsvp_questions).some((question) => question.kind === "diet"),
    },
    minutes: from !== null && to !== null && to > from ? to - from : null,
  };
}

export function EventPlanning({
  event,
  page,
  hosts,
  viewerId,
  guests,
  signupRows,
  hasRegistry,
  canEdit,
  canChangeInvitation,
  canShare,
  today: fixedToday,
}: {
  event: EventDetails;
  page: EventPlanPage;
  hosts: { userId: string }[];
  viewerId: string;
  guests: Pick<EventGuest, "id" | "name" | "rsvp_status" | "party_size" | "kids_count" | "invited_at">[];
  signupRows: HostSignupRow[];
  /** A registry is on the invitation. */
  hasRegistry: boolean;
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

  const readySetup = useMemo(() => readyPlanSetup(shownEvent, guests, hasRegistry), [shownEvent, guests, hasRegistry]);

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
 * "Start planning" on the Overview, for an event with no plan yet. It gives
 * the page its Planning tab. For an event with a ready-made plan, the starter
 * is a card with that plan's title (`readyTitle`).
 */
export function PlanStarter({ eventId, readyTitle }: { eventId: string; readyTitle?: string }) {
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
  if (readyTitle) return <ReadyPlanCard title={readyTitle} busy={busy} onStart={start} />;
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
