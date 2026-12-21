"use client";

// The event's details under its invitation on the Overview: the name, when,
// where and who hosts it. Each one changes in place. The buttons under the
// picture of the invitation, with its message, are here too.

import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, ExternalLink, MapPin, MessageSquareText, Paintbrush, PartyPopper, Users, Video } from "lucide-react";
import { DetailRow } from "@/components/detail-row";
import {
  DateEditor,
  HostedByEditor,
  MessageEditor,
  NameEditor,
  PlaceEditor,
  VideoLinkEditor,
} from "@/components/event-setting-editors";
import { EventTabLink } from "@/components/event-tabs";
import { useEditor, useEventSettings } from "@/components/setting-rows";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { addressViewers, addressViewersText, joinMode, joinModeText, videoHost } from "@/lib/event-rsvp-rules";
import { eventTypeLabel, formatEventDate, formatEventTime, type EventDetails } from "@/lib/events";
import type { EventFormHost } from "@/lib/events-page-types";
import { emailName, type LinkablePerson } from "@/lib/shown-hosts";

export type DetailsEvent = Pick<
  EventDetails,
  | "event_type"
  | "title"
  | "hosted_by"
  | "hosts_shown"
  | "email_name"
  | "event_date"
  | "start_time"
  | "end_time"
  | "time_zone"
  | "location_name"
  | "location_address"
  | "location_place_id"
  | "video_url"
  | "rsvp_by"
  | "open_rsvp"
  | "ask_to_join"
  | "hide_address"
  | "address_after_rsvp"
  | "show_guest_list"
  | "close_at_rsvp_by"
>;

export function EventDetailsCard({
  event: saved,
  hosts,
  linkable,
  mealTrain,
}: {
  event: DetailsEvent;
  /** The event's hosts, for "Hosted by". Without them, as in the demo, it's a text box. */
  hosts?: Omit<EventFormHost, "path">[];
  /** Who else a name on "Hosted by" can link to. */
  linkable?: LinkablePerson[];
  mealTrain: boolean;
}) {
  const { canEdit, shown } = useEventSettings();
  const event = shown(saved);
  const fromName = emailName(event);
  const time = formatEventTime(event);
  const when = event.event_date ? `${formatEventDate(event.event_date)}${time ? ` · ${time}` : ""}` : null;
  const addressText = addressViewersText(addressViewers(event));
  const where = [event.location_name, event.location_address].filter(Boolean).join("\n");
  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-2 p-4 text-sm">
        <h2 className="sr-only">Details</h2>
        <ul className="flex flex-col text-secondary">
          <Detail
            icon={PartyPopper}
            editLabel="Edit name and occasion"
            editor={(onDone) => <NameEditor event={event} onDone={onDone} />}
          >
            <span className="font-medium text-primary">{event.title}</span>
            <br />
            <span className="text-tertiary">{eventTypeLabel(event.event_type)}</span>
          </Detail>
          <Detail
            icon={CalendarDays}
            copy={when ? { text: when, label: "Copy date" } : null}
            editLabel={when ? "Edit date" : "Add a date"}
            editor={(onDone) => <DateEditor event={event} onDone={onDone} />}
          >
            {when ?? "No date yet"}
          </Detail>
          {(where || canEdit) && (
            <Detail
              icon={MapPin}
              copy={where ? { text: where, label: "Copy place" } : null}
              editLabel={where ? "Edit place" : mealTrain || event.video_url ? "Add a place" : "Add a place or video link"}
              editor={(onDone) => <PlaceEditor event={event} mealTrain={mealTrain} onDone={onDone} />}
            >
              {where ? (
                <>
                  {event.location_name}
                  {event.location_name && event.location_address && <br />}
                  {event.location_address && (
                    <span className="whitespace-pre-line text-tertiary">{event.location_address}</span>
                  )}
                </>
              ) : (
                "No place yet"
              )}
            </Detail>
          )}
          {/* Most events never have one, so there's no row until it's added, in the place's editor. */}
          {!mealTrain && event.video_url && (
            <Detail
              icon={Video}
              copy={{ text: event.video_url, label: "Copy video link" }}
              editLabel="Edit video link"
              editor={(onDone) => <VideoLinkEditor event={event} onDone={onDone} />}
            >
              Join on {videoHost(event.video_url)}
            </Detail>
          )}
          {(event.hosted_by || canEdit) && (
            <Detail
              icon={Users}
              editLabel="Edit hosted by"
              editor={(onDone) => <HostedByEditor event={event} hosts={hosts} linkable={linkable} onDone={onDone} />}
            >
              {event.hosted_by ? (
                `Hosted by ${event.hosted_by}`
              ) : (
                <span className="text-tertiary">No &quot;Hosted by&quot; line</span>
              )}
              {/* Shortened or picked, the name on emails says so: guests see it in their inbox. */}
              {fromName && fromName !== event.hosted_by && (
                <>
                  <br />
                  <span className="text-tertiary">Emails come from {fromName}</span>
                </>
              )}
            </Detail>
          )}
        </ul>
        <div className="flex flex-col items-start gap-2 border-t border-secondary pt-3">
          <ul className="flex flex-col gap-1 text-tertiary">
            <li>{joinModeText(joinMode(event))}</li>
            {addressText && <li>{addressText}</li>}
            {event.show_guest_list && <li>Guests see the guest list.</li>}
            {event.close_at_rsvp_by && event.rsvp_by && <li>RSVPs close after {formatEventDate(event.rsvp_by)}.</li>}
          </ul>
          <EventTabLink
            tab="settings"
            className="inline-flex items-center font-medium text-brand-tertiary hover:underline max-sm:min-h-11"
          >
            {canEdit ? "Change settings" : "See settings"}
          </EventTabLink>
        </div>
      </CardContent>
    </Card>
  );
}

function Detail({
  icon: Icon,
  copy,
  editLabel,
  editor,
  children,
}: {
  icon: typeof MapPin;
  copy?: { text: string; label: string } | null;
  editLabel: string;
  editor: (onDone: (saved: boolean) => void) => ReactNode;
  children: ReactNode;
}) {
  const { canEdit } = useEventSettings();
  const { open, setOpen, button, onDone, note } = useEditor();
  return (
    <li className={open ? "my-1 border-y border-secondary py-4 first:mt-0 first:border-t-0 first:pt-1 last:mb-0 last:border-b-0" : undefined}>
      {open ? (
        editor(onDone)
      ) : (
        <DetailRow
          copy={copy}
          edit={canEdit ? { onClick: () => setOpen(true), label: editLabel, ref: button } : null}
          note={note}
        >
          <div className="flex gap-2">
            <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-quaternary" />
            <span className="min-w-0 break-words">{children}</span>
          </div>
        </DetailRow>
      )}
    </li>
  );
}

/** Under the picture of the invitation: its design and its message, or for a co-host who can only view, a look at the real thing. */
export function InvitationCardActions({
  message: saved,
  designHref,
  previewHref,
}: {
  message: string | null;
  /** Null for a co-host who can only view. The support team's opens its read-only copy. */
  designHref: string | null;
  previewHref: string;
}) {
  const { canEdit, shown } = useEventSettings();
  const { message } = shown({ message: saved });
  const { open, setOpen, button, onDone, note } = useEditor();
  // The message editor takes the buttons' place, so there's one thing to do at a time.
  if (open) {
    return (
      <CardContent className="border-t border-secondary p-4">
        <MessageEditor message={message} onDone={onDone} />
      </CardContent>
    );
  }
  return (
    <CardContent className="flex flex-wrap items-center gap-2 border-t border-secondary p-3">
      {designHref && (
        <Button variant="outline" size="sm" asChild className="flex-1">
          <Link href={designHref}>
            <span className="inline-flex items-center gap-1.5">
              <Paintbrush aria-hidden="true" className="size-4 shrink-0" />
              Edit design
            </span>
          </Link>
        </Button>
      )}
      {canEdit && (
        <Button ref={button} type="button" variant="outline" size="sm" className="flex-1" onClick={() => setOpen(true)}>
          <span className="inline-flex items-center gap-1.5">
            <MessageSquareText aria-hidden="true" className="size-4 shrink-0" />
            {message ? "Edit message" : "Add a message"}
          </span>
        </Button>
      )}
      {!designHref && (
        <Button variant="outline" size="sm" asChild className="flex-1">
          <a href={previewHref} target="_blank" rel="noopener noreferrer">
            <span className="inline-flex items-center gap-1.5">
              <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
              Preview
            </span>
          </a>
        </Button>
      )}
      {note}
    </CardContent>
  );
}
