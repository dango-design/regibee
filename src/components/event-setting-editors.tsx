"use client";

// The editors that open in place on an event's host page: its name, date,
// place and the rest. Each holds its own fields and sends only those
// (SettingForm, src/components/setting-rows.tsx). The edit page and a new
// event have the same fields in EventForm.

import { useEffect, useState } from "react";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { SelectField } from "@/components/base/select/select-field";
import { TextArea } from "@/components/base/textarea/textarea";
import { GiftNoteField } from "@/components/gift-note-field";
import { EmailNameInput, HostedByField } from "@/components/hosted-by-field";
import { OccasionField } from "@/components/occasion-field";
import { PlaceFields, type PlaceValue } from "@/components/place-fields";
import { RsvpQuestionsEditor } from "@/components/rsvp-questions-editor";
import { SettingForm } from "@/components/setting-rows";
import { GUEST_LIST_GROUPS, guestListGroups, type GuestListGroup } from "@/lib/event-guest-list";
import { addressFieldHint, addressViewers } from "@/lib/event-rsvp-rules";
import { EVENT_TYPE_OPTIONS, timeZoneOptions, type EventDetails } from "@/lib/events";
import type { EventFormHost } from "@/lib/events-page-types";
import type { RsvpQuestion } from "@/lib/rsvp-questions";
import { hostedByText, readShownHosts, startingShownHosts, type LinkablePerson, type ShownHost } from "@/lib/shown-hosts";

type Done = { onDone: (saved: boolean) => void };

export function NameEditor({ event, onDone }: Done & { event: Pick<EventDetails, "event_type" | "title"> }) {
  const [eventType, setEventType] = useState(event.event_type);
  const [title, setTitle] = useState(event.title);
  return (
    <SettingForm settings={{ title, eventType }} onDone={onDone}>
      <Input
        label="Event name"
        value={title}
        onChange={setTitle}
        isRequired
        maxLength={120}
        placeholder={EVENT_TYPE_OPTIONS.find((o) => o.value === eventType)?.titlePlaceholder}
      />
      <OccasionField value={eventType} onChange={setEventType} />
    </SettingForm>
  );
}

export function DateEditor({
  event,
  onDone,
}: Done & { event: Pick<EventDetails, "event_date" | "start_time" | "end_time" | "time_zone"> }) {
  const [eventDate, setEventDate] = useState(event.event_date ?? "");
  const [startTime, setStartTime] = useState(event.start_time?.slice(0, 5) ?? "");
  const [endTime, setEndTime] = useState(event.end_time?.slice(0, 5) ?? "");
  const [timeZone, setTimeZone] = useState(event.time_zone ?? "");
  // An event with no time zone yet starts in the browser's, once there's
  // something to save with it. Opening the editor alone changes nothing.
  const [browserZone, setBrowserZone] = useState("");
  useEffect(() => setBrowserZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  const changed =
    eventDate !== (event.event_date ?? "") ||
    startTime !== (event.start_time?.slice(0, 5) ?? "") ||
    endTime !== (event.end_time?.slice(0, 5) ?? "");
  return (
    <SettingForm
      settings={{ eventDate, startTime, endTime, timeZone: timeZone || (changed ? browserZone : "") }}
      onDone={onDone}
    >
      <Input label="Date" type="date" value={eventDate} onChange={setEventDate} />
      <div className="grid grid-cols-2 gap-4">
        <Input label="Starts" type="time" value={startTime} onChange={setStartTime} />
        <Input label="Ends (optional)" type="time" value={endTime} onChange={setEndTime} />
      </div>
      <SelectField
        label="Time zone"
        value={timeZone || browserZone}
        onChange={setTimeZone}
        options={timeZoneOptions(timeZone || browserZone)}
      />
    </SettingForm>
  );
}

export function PlaceEditor({
  event,
  mealTrain,
  onDone,
}: Done & {
  event: Pick<
    EventDetails,
    "location_name" | "location_address" | "location_place_id" | "hide_address" | "address_after_rsvp" | "video_url"
  >;
  /** Only the drop-off address, which waits until someone signs up. */
  mealTrain: boolean;
}) {
  const [place, setPlace] = useState<PlaceValue>({
    name: event.location_name ?? "",
    address: event.location_address ?? "",
    placeId: event.location_place_id ?? null,
  });
  // Once there's a link, it has its own row and editor.
  const offersVideo = !mealTrain && !event.video_url;
  const [videoUrl, setVideoUrl] = useState("");
  return (
    <SettingForm
      settings={{
        locationName: place.name,
        locationAddress: place.address,
        locationPlaceId: place.placeId ?? "",
        // Left out while it's empty, so it can't clear a link another host just added.
        ...(videoUrl.trim() && { videoUrl }),
      }}
      onDone={onDone}
    >
      {mealTrain ? (
        <PlaceFields
          value={place}
          onChange={setPlace}
          addressOnly
          addressLabel="Drop-off address"
          addressHint="Only people who sign up for a day see it."
        />
      ) : (
        <PlaceFields
          value={place}
          onChange={setPlace}
          namePlaceholder={`e.g., "Grandma's house" or "The Garden Room"`}
          addressHint={addressFieldHint(addressViewers(event))}
        />
      )}
      {offersVideo && <VideoLinkInput label="Link to join online (optional)" value={videoUrl} onChange={setVideoUrl} />}
    </SettingForm>
  );
}

function VideoLinkInput(props: { label: string; value: string; onChange: (value: string) => void }) {
  return <Input {...props} type="url" maxLength={500} placeholder="zoom.us/j/123456789" />;
}

export function VideoLinkEditor({ event, onDone }: Done & { event: Pick<EventDetails, "video_url"> }) {
  const [videoUrl, setVideoUrl] = useState(event.video_url ?? "");
  return (
    <SettingForm settings={{ videoUrl }} onDone={onDone}>
      <VideoLinkInput label="Link to join online" value={videoUrl} onChange={setVideoUrl} />
    </SettingForm>
  );
}

export function HostedByEditor({
  event,
  hosts,
  linkable = [],
  onDone,
}: Done & {
  event: Pick<EventDetails, "hosted_by" | "hosts_shown" | "email_name">;
  /** The event's hosts, who can be on the line as accounts. Without them, as in the demo, it's a text box. */
  hosts?: Omit<EventFormHost, "path">[];
  /** Who else a name can link to. */
  linkable?: LinkablePerson[];
}) {
  const [typed, setTyped] = useState(event.hosted_by ?? "");
  const [shown, setShown] = useState<ShownHost[]>(() =>
    startingShownHosts(event, hosts ?? [], linkable),
  );
  const [fromName, setFromName] = useState(event.email_name ?? "");
  const clean = readShownHosts(shown) ?? [];
  const line = hosts ? hostedByText(clean) : typed;
  return (
    <SettingForm
      settings={{
        ...(hosts ? { hostedBy: line, hostsShown: JSON.stringify(clean) } : { hostedBy: typed }),
        emailName: fromName,
      }}
      onDone={onDone}
    >
      {hosts ? (
        <HostedByField value={shown} onChange={setShown} hosts={hosts} linkable={linkable} />
      ) : (
        <Input label="Hosted by (optional)" value={typed} onChange={setTyped} maxLength={120} />
      )}
      <EmailNameInput value={fromName} onChange={setFromName} hostedBy={line} hostsShown={hosts ? clean : null} />
    </SettingForm>
  );
}

export function MessageEditor({ message, onDone }: Done & { message: string | null }) {
  const [text, setText] = useState(message ?? "");
  return (
    <SettingForm
      settings={{ message: text }}
      note="Guests read this on the invitation. Your first invitation email starts with it too."
      onDone={onDone}
    >
      <TextArea
        label="Message on the invitation"
        value={text}
        onChange={setText}
        maxLength={2000}
        rows={5}
        placeholder="Parking, dress code, what to bring: anything guests should know."
      />
    </SettingForm>
  );
}

export function GuestLimitEditor({ capacity, onDone }: Done & { capacity: number | null }) {
  const [limit, setLimit] = useState(capacity ? String(capacity) : "");
  return (
    <SettingForm
      settings={{ capacity: limit }}
      note="Raising it lets people in from the waitlist and emails them."
      onDone={onDone}
    >
      <Input
        aria-label="Event guest limit"
        type="number"
        inputMode="numeric"
        value={limit}
        onChange={setLimit}
        placeholder="No limit"
      />
    </SettingForm>
  );
}

export function DeadlineEditor({ rsvpBy, onDone }: Done & { rsvpBy: string | null }) {
  const [date, setDate] = useState(rsvpBy ?? "");
  return (
    <SettingForm settings={{ rsvpBy: date }} onDone={onDone}>
      <Input aria-label="RSVP deadline" type="date" value={date} onChange={setDate} />
    </SettingForm>
  );
}

export function QuestionsEditor({
  questions: saved,
  answerCounts,
  onDone,
}: Done & { questions: RsvpQuestion[]; answerCounts: Record<string, number> }) {
  const [questions, setQuestions] = useState(saved);
  return (
    <SettingForm settings={{ rsvpQuestions: JSON.stringify(questions) }} onDone={onDone}>
      <RsvpQuestionsEditor questions={questions} onChange={setQuestions} answerCounts={answerCounts} hideTitle />
    </SettingForm>
  );
}

export function GuestListGroupsEditor({
  event,
  onDone,
}: Done & { event: Pick<EventDetails, "guest_list_groups" | "guest_list_shows"> }) {
  const [groups, setGroups] = useState<GuestListGroup[]>(() => guestListGroups(event));
  return (
    <SettingForm settings={{ guestListGroups: groups.join(",") }} onDone={onDone}>
      <div role="group" aria-label="Who it lists" className="grid grid-cols-2 gap-x-5 gap-y-2">
        {GUEST_LIST_GROUPS.map((group) => {
          const on = groups.includes(group.value);
          return (
            <Checkbox
              key={group.value}
              isSelected={on}
              // The guest list always lists one group at least, so the last ticked box stays ticked.
              isReadOnly={on && groups.length === 1}
              onChange={(checked) =>
                setGroups(
                  GUEST_LIST_GROUPS.map((g) => g.value).filter((g) => (g === group.value ? checked : groups.includes(g))),
                )
              }
              label={<span className="font-normal">{group.label}</span>}
            />
          );
        })}
      </div>
    </SettingForm>
  );
}

export function ExchangeBudgetEditor({ budget, onDone }: Done & { budget: string | null }) {
  const [amount, setAmount] = useState(budget ?? "");
  return (
    <SettingForm settings={{ exchangeBudget: amount }} onDone={onDone}>
      <Input aria-label="Budget" value={amount} onChange={setAmount} maxLength={40} placeholder="$25" />
    </SettingForm>
  );
}

export function DrawDateEditor({ drawBy, onDone }: Done & { drawBy: string | null }) {
  const [date, setDate] = useState(drawBy ?? "");
  return (
    <SettingForm settings={{ exchangeDrawBy: date }} onDone={onDone}>
      <Input aria-label="Draw names by" type="date" value={date} onChange={setDate} />
    </SettingForm>
  );
}

export function GiftNoteEditor({ giftNote, onDone }: Done & { giftNote: string | null }) {
  const [note, setNote] = useState(giftNote ?? "");
  return (
    <SettingForm settings={{ giftNote: note }} onDone={onDone}>
      <GiftNoteField value={note} onChange={setNote} />
    </SettingForm>
  );
}
