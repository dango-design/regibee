"use client";

import { useState } from "react";
import { Eye, MailOpen, MessageCircle, Reply, UserPen } from "lucide-react";
import { SegmentedControl } from "@/components/segmented-control";
import { RSVP_LABELS, type RsvpStatus } from "@/lib/events";
import { RSVP_STATUS_STYLES } from "@/lib/rsvp-status-styles";
import { ACTIVITY_ID, activityLabel, activityTime, isAnswer, type GuestActivity as Activity, type GuestActivityKind } from "@/lib/guest-activity";
import { EMAIL_OPEN_HINT } from "@/lib/guest-opens";
import { cx } from "@/lib/utils/cx";

const ICONS: Record<GuestActivityKind, typeof Eye> = {
  replied: Reply,
  // A host did this one, not the guest.
  changed: UserPen,
  viewed: Eye,
  opened_email: MailOpen,
  commented: MessageCircle,
};

type Show = "all" | "replies";

/** How many lines show before "Show all". */
const SHORT_LIST = 10;

/**
 * What guests did with their invitation, newest first, under the guest list
 * (src/lib/guest-activity.ts). Clicking a line opens that guest's details,
 * when `onOpenGuest` is given.
 */
export function GuestActivity({
  activity,
  timeZone,
  onOpenGuest,
}: {
  activity: Activity[];
  timeZone: string | null;
  onOpenGuest?: (guestId: string) => void;
}) {
  const [show, setShow] = useState<Show>("all");
  const [all, setAll] = useState(false);
  if (activity.length === 0) return null;
  const replies = activity.filter(isAnswer);
  const matching = show === "replies" ? replies : activity;
  const shown = all ? matching : matching.slice(0, SHORT_LIST);

  return (
    <section id={ACTIVITY_ID} aria-labelledby="activity-heading" className="scroll-mt-24 rounded-xl border border-secondary">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-secondary p-4">
        <h2 id="activity-heading" className="mr-auto font-semibold text-primary">
          Activity
        </h2>
        {replies.length > 0 && replies.length < activity.length && (
          <SegmentedControl<Show>
            label="Show"
            hideLabel
            value={show}
            onChange={setShow}
            options={[
              { value: "all", label: "Everything" },
              { value: "replies", label: "Replies" },
            ]}
            className="w-52"
          />
        )}
      </div>
      <ol className="divide-y divide-secondary">
        {shown.map((item) => {
          const guestId = item.guestId;
          const line = <ActivityLine item={item} timeZone={timeZone} />;
          return (
            <li key={item.id}>
              {guestId && onOpenGuest ? (
                <button
                  type="button"
                  onClick={() => onOpenGuest(guestId)}
                  className="flex w-full cursor-pointer flex-wrap gap-x-3 gap-y-1 px-4 py-3 text-left outline-focus-ring hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2"
                >
                  {line}
                </button>
              ) : (
                <div className="flex flex-wrap gap-x-3 gap-y-1 px-4 py-3">{line}</div>
              )}
            </li>
          );
        })}
      </ol>
      {matching.length > SHORT_LIST && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="w-full cursor-pointer border-t border-secondary px-4 py-3 text-left text-sm font-medium text-brand-tertiary hover:underline max-sm:min-h-11"
        >
          {all ? "Show fewer" : `Show all ${matching.length}`}
        </button>
      )}
    </section>
  );
}

function ActivityLine({ item, timeZone }: { item: Activity; timeZone: string | null }) {
  const Icon = ICONS[item.kind];
  const status = item.status as RsvpStatus | undefined;
  return (
    <>
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-quaternary" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span>
            <span className="font-medium text-primary">{item.name}</span>{" "}
            <span className="text-tertiary" title={item.kind === "opened_email" ? EMAIL_OPEN_HINT : undefined}>
              {activityLabel(item)}
            </span>
          </span>
          {status && (
            <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium", RSVP_STATUS_STYLES[status])}>
              {RSVP_LABELS[status]}
              {status !== "no" && (item.partySize ?? 1) > 1 ? ` · ${item.partySize}` : ""}
            </span>
          )}
        </span>
        {item.text && <span className="mt-1 line-clamp-2 block text-sm break-words text-secondary">{item.text}</span>}
      </span>
      {/* Under the rest on a phone, where it would squeeze the name. */}
      <span className="shrink-0 text-sm text-tertiary max-sm:basis-full max-sm:pl-7">{activityTime(item.at, timeZone)}</span>
    </>
  );
}
