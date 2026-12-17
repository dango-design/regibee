// The Settings tab of an event's host page: every setting as a row with its
// value, grouped like the edit page. A row opens its section of the edit page
// (src/lib/edit-event-sections.ts). A co-host who can only view sees the
// values, with nothing to click. The hosts' card goes under them.

import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { eventTypeLabel, exchangeKind, formatEventDate, type EventDetails, type GiftExchange } from "@/lib/events";
import { joinMode, videoHost, type JoinMode } from "@/lib/event-rsvp-rules";
import { commentsSummary, guestListSummary } from "@/lib/event-guest-list";
import { offersHidingGifts } from "@/lib/gifts";
import { partyLimitText } from "@/lib/party-limits";
import { designerHref, editSectionHref, type EditEventSection } from "@/lib/edit-event-sections";

type SettingsEvent = Pick<
  EventDetails,
  | "event_type"
  | "title"
  | "hosted_by"
  | "event_date"
  | "location_name"
  | "location_address"
  | "message"
  | "image_url"
  | "rsvp_by"
  | "max_party_size"
  | "open_rsvp"
  | "ask_to_join"
  | "hide_address"
  | "email_host_on_rsvp"
  | "gift_note"
  | "remind_day_before"
  | "capacity"
  | "close_at_rsvp_by"
  | "video_url"
  | "show_guest_list"
  | "guest_list_shows"
  | "guest_list_groups"
  | "guest_list_after_rsvp"
  | "allow_comments"
  | "feed_rsvps"
  | "feed_times"
  | "hide_gifts"
  | "retry_bounced_emails"
>;

const JOIN_MODE_LABELS: Record<JoinMode, string> = {
  open: "Anyone with the link",
  ask: "Ask to join",
  invited: "Invited guests only",
};

interface Row {
  label: string;
  value: string;
  section: EditEventSection;
}

function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function onOff(value: boolean | null | undefined): string {
  return value ? "On" : "Off";
}

export function EventSettingsPanel({
  event,
  time,
  questionCount,
  lists,
  exchange,
  mealTrain,
  editPath,
  viewOnly,
  hosts,
}: {
  event: SettingsEvent;
  time: string | null;
  questionCount: number;
  /** The lists on the event. */
  lists: readonly { eventCanHide?: boolean }[];
  exchange: Pick<GiftExchange, "kind"> | null;
  /** A meal train asks for a drop-off address, with no video link. */
  mealTrain: boolean;
  editPath: string;
  viewOnly: boolean;
  /** The hosts' card. */
  hosts: ReactNode;
}) {
  const groups: { title: string; rows: Row[] }[] = [
    {
      title: "Details",
      rows: [
        { label: "Occasion", value: eventTypeLabel(event.event_type), section: "details" },
        { label: "Name", value: event.title, section: "details" },
        { label: "Hosted by", value: event.hosted_by || "Not set", section: "details" },
      ],
    },
    {
      title: "Invitation",
      rows: [
        { label: "Design", value: event.image_url ? "Your picture" : "Color and pattern", section: "invitation" },
        { label: "Message to guests", value: event.message ? "Added" : "None", section: "message" },
      ],
    },
    {
      title: "When and where",
      rows: [
        {
          label: "Date",
          value: event.event_date ? `${formatEventDate(event.event_date)}${time ? ` · ${time}` : ""}` : "Not set",
          section: "when",
        },
        mealTrain
          ? { label: "Drop-off address", value: event.location_address || "Not set", section: "where" }
          : { label: "Place", value: event.location_name || event.location_address || "Not set", section: "where" },
        ...(mealTrain
          ? []
          : [
              { label: "Video link", value: event.video_url ? videoHost(event.video_url) : "None", section: "where" as const },
              {
                label: "Address shows to",
                value: event.hide_address ? "Guests only" : "Anyone with the link",
                section: "where" as const,
              },
            ]),
      ],
    },
    {
      title: "RSVPs",
      rows: [
        { label: "Who can RSVP", value: JOIN_MODE_LABELS[joinMode(event)], section: "rsvps" },
        { label: "People per RSVP", value: partyLimitText(event.max_party_size), section: "rsvps" },
        { label: "Guest limit", value: event.capacity ? String(event.capacity) : "No limit", section: "rsvps" },
        {
          label: "Reply by",
          value: event.rsvp_by ? `${shortDate(event.rsvp_by)}${event.close_at_rsvp_by ? ", then closed" : ""}` : "Not set",
          section: "rsvps",
        },
        {
          label: "Questions",
          value: questionCount === 0 ? "None" : questionCount === 1 ? "1 question" : `${questionCount} questions`,
          section: "rsvps",
        },
        { label: "Guests see the guest list", value: guestListSummary(event), section: "rsvps" },
        { label: "Comments", value: commentsSummary(event), section: "rsvps" },
        { label: "Email me each RSVP", value: onOff(event.email_host_on_rsvp), section: "rsvps" },
        { label: "Reminder the day before", value: onOff(event.remind_day_before ?? true), section: "rsvps" },
        { label: "Keep emailing addresses that bounce", value: onOff(event.retry_bounced_emails), section: "rsvps" },
      ],
    },
    {
      title: "Gifts",
      rows: [
        {
          label: "Gift lists",
          value: lists.length === 0 ? "None" : lists.length === 1 ? "1 list" : `${lists.length} lists`,
          section: "gifts",
        },
        { label: "Gift note", value: event.gift_note ? "Added" : "None", section: "gifts" },
        // Only when the edit page offers it: an event can't hide a registry's gifts.
        ...(offersHidingGifts({ eventType: event.event_type, lists, exchange: exchange !== null })
          ? [
              {
                label: "Hide gifts from the people they're for",
                value: onOff(event.hide_gifts !== false),
                section: "gifts" as const,
              },
            ]
          : []),
        {
          label: "Gift exchange",
          value: !exchange ? "None" : exchangeKind(exchange) === "everyone" ? "Everyone gives everyone" : "Name draw",
          section: "exchange",
        },
      ],
    },
  ];

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-8">
        {groups.map((group) => (
          <section key={group.title} aria-labelledby={`settings-${group.title}`}>
            <h2
              id={`settings-${group.title}`}
              className="px-1 pb-2 text-xs font-semibold tracking-wide text-tertiary uppercase"
            >
              {group.title}
            </h2>
            <ul className="overflow-hidden rounded-xl border border-secondary bg-primary">
              {group.rows.map((row) => (
                <li key={row.label} className="border-t border-secondary first:border-t-0">
                  {viewOnly ? (
                    <div className="flex min-h-13 items-center gap-3 px-4 py-3">
                      <RowText row={row} />
                    </div>
                  ) : (
                    <Link
                      // The Design row opens the invitation designer itself.
                      href={row.label === "Design" ? designerHref(editPath) : editSectionHref(editPath, row.section)}
                      className="flex min-h-13 items-center gap-3 px-4 py-3 outline-focus-ring hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2"
                    >
                      <RowText row={row} />
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-quaternary" />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <aside className="flex flex-col gap-4">{hosts}</aside>
    </div>
  );
}

function RowText({ row }: { row: Row }) {
  return (
    <>
      <span className="flex-1 text-primary">{row.label}</span>
      <span className="min-w-0 truncate text-right text-tertiary sm:max-w-[60%]">{row.value}</span>
    </>
  );
}
