"use client";

// The reminder Regibee sends guests before the event, opened from the
// Messages tab's timeline. It shows the email as the first guest would get it
// now, and who that is. Its words are set, so each guest gets the event as it
// is that day and what they signed up for. The host can add a note, pick the
// day it goes, leave guests out, or turn it off.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/base/textarea/textarea";
import { AutomaticGuestList, AutomaticGuestRow, ReminderSwitch, sameSkip } from "@/components/automatic-reminder";
import { EmailEditor, SaveEmailDialog, type EditorView } from "@/components/email-editor";
import { EmailPane } from "@/components/email-pane";
import { CONFIRM_CLOSE_MS } from "@/components/send-confirm-dialog";
import { SITE_UPDATED_COPY, answerFrom } from "@/lib/action-answer";
import { dayBeforeReminderHtml } from "@/lib/email-templates";
import { SelectField } from "@/components/base/select/select-field";
import { MAX_DAY_BEFORE_NOTE_LENGTH, addDays, dayBeforeSubject, daysBetween } from "@/lib/event-updates";
import { formatShortEventDate, type EventGuest } from "@/lib/events";
import type { EventEmailDetails } from "@/lib/event-sends";
import { rsvpClosedReason } from "@/lib/event-rsvp-rules";
import type { SendSetup } from "@/lib/events-page-types";
import { automaticGuests, dayBeforeChoices, dayBeforeGroup, skippedIds, type DayBeforeReply, type TimelineEvent } from "@/lib/message-timeline";
import type { PlainEventLinks } from "@/lib/plain-event-links";
import { saveDayBeforeReminder } from "@/lib/actions/event-sends";

/** The email as one guest gets it. Without `links`, its links go nowhere. */
export function dayBeforePreview(opts: {
  /** Its title too (dayBeforeSubject). */
  subject: string;
  details: EventEmailDetails;
  /** On a meal train, what a guest who signed up gets: the address too. */
  detailsAfterSignup?: EventEmailDetails;
  /** The invitation's design and colors, and the details as a guest who hasn't replied gets them. The demo has none. */
  setup?: Pick<SendSetup, "designUrl" | "colors" | "detailsBeforeRsvp"> | null;
  hostName: string;
  note: string | null | undefined;
  /** What that guest signed up for. */
  signups?: string[];
  /** That guest's answer. Without one, it's as someone going gets it. */
  reply?: DayBeforeReply;
  /** RSVPs will have closed by the day it goes. */
  closed?: boolean;
  /** Where its links go. Without them, they go nowhere. */
  links?: PlainEventLinks | null;
}) {
  const reply = opts.reply ?? { status: "yes", people: 1 };
  return dayBeforeReminderHtml({
    subject: opts.subject,
    hostName: opts.hostName,
    event:
      (opts.signups?.length && opts.detailsAfterSignup) ||
      (reply.status === "pending" && opts.setup?.detailsBeforeRsvp) ||
      opts.details,
    reply,
    closed: opts.closed,
    designUrl: opts.setup?.designUrl,
    colors: opts.setup?.colors,
    rsvpUrl: opts.links?.rsvpUrl ?? "#",
    note: opts.note,
    signups: opts.signups,
    ...(opts.details.date && { calendarUrl: opts.links?.calendarUrl ?? "#" }),
  });
}

export function DayBeforeDialog({
  open,
  onOpenChange,
  eventId,
  event,
  date: savedDate,
  today,
  guests,
  signupsByGuest = {},
  hostName,
  details,
  detailsAfterSignup,
  setup,
  save = saveDayBeforeReminder,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  event: Pick<TimelineEvent, "event_date" | "rsvp_by" | "auto_rsvp_reminder" | "rsvp_reminder_days" | "remind_day_before" | "day_before_skip"> & {
    day_before_note?: string | null;
    close_at_rsvp_by?: boolean | null;
  };
  /** The day it goes now, and today where the event is, as YYYY-MM-DD. */
  date: string;
  today: string;
  guests: EventGuest[];
  /** What each guest signed up for, by their id. */
  signupsByGuest?: Record<string, string[]>;
  /** The name it goes out in, whoever is looking (SendSetup.automaticHostName). */
  hostName: string;
  details: EventEmailDetails;
  detailsAfterSignup?: EventEmailDetails;
  setup?: SendSetup | null;
  save?: (eventId: string, input: { on?: boolean; days?: number; note?: string; skip?: string[] }) => Promise<{ error: string | null }>;
}) {
  const router = useRouter();
  // As it was when it opened.
  const [saved] = useState(() => ({
    on: event.remind_day_before !== false,
    days: event.event_date ? daysBetween(savedDate, event.event_date) : 1,
    note: event.day_before_note ?? "",
    skip: new Set(skippedIds("day_before", event)) as ReadonlySet<string>,
  }));
  const [on, setOn] = useState(saved.on);
  const [days, setDays] = useState(saved.days);
  const [note, setNote] = useState(saved.note);
  const [skip, setSkip] = useState(saved.skip);
  const [view, setView] = useState<EditorView>("edit");
  const [choosing, setChoosing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const date = event.event_date ? addDays(event.event_date, -days) : savedDate;
  const subject = dayBeforeSubject(details.title, days);
  const list = automaticGuests("day_before", guests, skip, date, event);
  const first = list.emailed.find((g) => !g.off);
  const changes = {
    ...(on !== saved.on && { on }),
    ...(days !== saved.days && { days }),
    ...(note.trim() !== saved.note.trim() && { note }),
    ...(!sameSkip(skip, saved.skip) && { skip: [...skip] }),
  };
  const changed = Object.keys(changes).length > 0;

  const submit = async () => {
    setSaving(true);
    setError("");
    const result = changed ? await answerFrom(save(eventId, changes), undefined, SITE_UPDATED_COPY) : { error: null };
    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (changed) toast.success(on ? "Reminder saved" : "Reminder turned off");
    onOpenChange(false);
    router.refresh();
  };

  const close = () => (changed ? setAsking(true) : onOpenChange(false));

  return (
    <EmailEditor
      open={open}
      title="Event reminder"
      badge="Automatic"
      onClose={close}
      onEscape={() => (choosing ? setChoosing(false) : close())}
      busy={saving}
      view={view}
      onViewChange={setView}
      list={choosing && <AutomaticGuestList guests={list} skip={skip} onChange={setSkip} onDone={() => setChoosing(false)} />}
      form={
        <>
          <ReminderSwitch on={on} onChange={setOn} />
          <SelectField
            label="When"
            value={String(days)}
            onChange={(value) => setDays(Number(value))}
            options={dayBeforeChoices({ eventDate: event.event_date ?? addDays(savedDate, 1), today, days: saved.days }).map((choice) => ({
              value: String(choice.days),
              label: `${formatShortEventDate(choice.date)}, ${choice.days === 1 ? "the day" : `${choice.days} days`} before`,
            }))}
          />
          <AutomaticGuestRow group={dayBeforeGroup(event, date)} guests={list} onOpen={() => setChoosing(true)} />
          <TextArea
            label="Your note"
            value={note}
            onChange={setNote}
            rows={5}
            textAreaClassName="field-sizing-content min-h-30"
            maxLength={MAX_DAY_BEFORE_NOTE_LENGTH}
            placeholder="Parking is behind the building."
          />
        </>
      }
      preview={
        <EmailPane
          fill
          email={{
            subject,
            html: dayBeforePreview({
              subject,
              details,
              detailsAfterSignup,
              setup,
              hostName,
              note,
              reply: first?.reply,
              closed: rsvpClosedReason(event, date, false) === "deadline",
              signups: first?.covers.flatMap((id) => signupsByGuest[id] ?? []),
            }),
            from: `${hostName} via Regibee`,
            to: first?.name ?? "guests",
          }}
        />
      }
      footer={
        <>
          {error && (
            <p role="alert" className="text-sm text-error-primary sm:text-right">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 max-sm:*:flex-1">
            <Button variant="outline" onClick={close} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={submit} loading={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </>
      }
    >
      <SaveEmailDialog
        open={asking}
        draft={false}
        onKeepEditing={() => setAsking(false)}
        onDiscard={() => {
          setAsking(false);
          setTimeout(() => onOpenChange(false), CONFIRM_CLOSE_MS);
        }}
        onSave={() => {
          setAsking(false);
          setSaving(true);
          setTimeout(() => void submit(), CONFIRM_CLOSE_MS);
        }}
      />
    </EmailEditor>
  );
}
