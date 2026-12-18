"use client";

// The Settings tab of an event's host page: how guests RSVP, what they see and
// which emails go out, with the hosts' card beside it. Each row changes in
// place (src/components/setting-rows.tsx). A co-host who can only view, and
// the support team, see the values with nothing to change.
//
// The event's own details, like its name, date and message, are on the
// Overview, and its gift settings are on the Gifts tab. A gift exchange has its
// own tab once there is one. Until then, the row here starts it.

import type { ReactNode } from "react";
import {
  GuestLimitEditor,
  GuestListGroupsEditor,
  QuestionsEditor,
  ReplyByEditor,
} from "@/components/event-setting-editors";
import { ChoiceRow, EditRow, LinkRow, SettingGroup, SwitchRow, useEventSettings } from "@/components/setting-rows";
import { GUEST_LIST_WHEN, guestListGroups, guestListGroupsLabel } from "@/lib/event-guest-list";
import { JOIN_MODES, joinMode } from "@/lib/event-rsvp-rules";
import { rsvpReminderDays } from "@/lib/event-updates";
import type { EventDetails } from "@/lib/events";
import { partyLimitChoices, partyLimitText } from "@/lib/party-limits";
import { storedQuestions } from "@/lib/rsvp-questions";

type SettingsEvent = Pick<
  EventDetails,
  | "open_rsvp"
  | "ask_to_join"
  | "max_party_size"
  | "capacity"
  | "rsvp_by"
  | "close_at_rsvp_by"
  | "auto_rsvp_reminder"
  | "rsvp_reminder_days"
  | "ask_kids"
  | "rsvp_questions"
  | "hide_address"
  | "show_guest_list"
  | "guest_list_shows"
  | "guest_list_groups"
  | "guest_list_after_rsvp"
  | "allow_comments"
  | "feed_rsvps"
  | "feed_times"
  | "email_host_on_rsvp"
  | "remind_day_before"
  | "retry_bounced_emails"
>;

function longDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function EventSettingsPanel({
  event: saved,
  answerCounts = {},
  mealTrain,
  exchangeHref,
  hosts,
}: {
  event: SettingsEvent;
  /** How many guests answered each question, for the warning before one is removed. */
  answerCounts?: Record<string, number>;
  /** A meal train always hides its address until someone signs up, so there's no choice to show. */
  mealTrain: boolean;
  /** Where to set up a gift exchange. Null when the event has one, or can't. */
  exchangeHref: string | null;
  /** The hosts' card. */
  hosts: ReactNode;
}) {
  const event = useEventSettings().shown(saved);
  const questions = storedQuestions(event.rsvp_questions);
  const join = joinMode(event);
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-8">
        <SettingGroup title="RSVPs">
          <ChoiceRow
            label="Who can RSVP"
            hint={join === "ask" ? "You approve each person. Guests you invite with their own link don't ask." : undefined}
            value={join}
            options={JOIN_MODES}
            onChange={(joinMode) => ({ joinMode })}
          />
          <ChoiceRow
            label="People per RSVP"
            hint="Including the guest."
            value={String(event.max_party_size)}
            options={partyLimitChoices(event.max_party_size).map((limit) => ({
              value: String(limit),
              label: partyLimitText(limit),
            }))}
            onChange={(maxPartySize) => ({ maxPartySize })}
          />
          <EditRow
            label="Guest limit"
            value={event.capacity ? String(event.capacity) : "No limit"}
            editor={(onDone) => <GuestLimitEditor capacity={event.capacity ?? null} onDone={onDone} />}
          />
          <EditRow
            label="Reply by"
            value={event.rsvp_by ? longDate(event.rsvp_by) : "Not set"}
            editor={(onDone) => <ReplyByEditor rsvpBy={event.rsvp_by} onDone={onDone} />}
          />
          {event.rsvp_by && (
            <>
              <SwitchRow
                sub
                label="Close RSVPs after this date"
                value={Boolean(event.close_at_rsvp_by)}
                onChange={(on) => ({ closeAtRsvpBy: String(on) })}
              />
              <SwitchRow
                sub
                label={`Remind guests who haven't replied, ${rsvpReminderDays(event) === 1 ? "the day" : `${rsvpReminderDays(event)} days`} before`}
                value={event.auto_rsvp_reminder ?? true}
                onChange={(on) => ({ autoRsvpReminder: String(on) })}
              />
            </>
          )}
          <SwitchRow
            label="Ask how many children are coming"
            value={Boolean(event.ask_kids)}
            onChange={(on) => ({ askKids: String(on) })}
          />
          <EditRow
            label="Questions"
            value={
              questions.length === 0 ? "None" : questions.length === 1 ? "1 question" : `${questions.length} questions`
            }
            editor={(onDone) => <QuestionsEditor questions={questions} answerCounts={answerCounts} onDone={onDone} />}
          />
        </SettingGroup>

        <SettingGroup title="What guests see">
          <SwitchRow
            label="Guests see the guest list"
            hint="Their names, to other guests on the list."
            value={Boolean(event.show_guest_list)}
            onChange={(on) => ({ showGuestList: String(on) })}
          />
          {event.show_guest_list && (
            <>
              <EditRow
                sub
                label="Who it lists"
                value={guestListGroupsLabel(guestListGroups(event))}
                editor={(onDone) => <GuestListGroupsEditor event={event} onDone={onDone} />}
              />
              <ChoiceRow
                sub
                label="When"
                value={event.guest_list_after_rsvp ? "after" : "before"}
                options={GUEST_LIST_WHEN}
                onChange={(when) => ({ guestListAfterRsvp: String(when === "after") })}
              />
            </>
          )}
          <SwitchRow
            label="Guests can post comments on the invitation"
            value={Boolean(event.allow_comments)}
            onChange={(on) => ({ allowComments: String(on) })}
          />
          {event.allow_comments && (
            <>
              {event.show_guest_list && (
                <SwitchRow
                  sub
                  label="Show RSVPs in the comments"
                  value={event.feed_rsvps !== false}
                  onChange={(on) => ({ feedRsvps: String(on) })}
                />
              )}
              <SwitchRow
                sub
                label="Show when comments were posted"
                value={event.feed_times !== false}
                onChange={(on) => ({ feedTimes: String(on) })}
              />
            </>
          )}
          {!mealTrain && (
            <SwitchRow
              label="Show the address and video link only to guests"
              value={Boolean(event.hide_address)}
              onChange={(on) => ({ hideAddress: String(on) })}
            />
          )}
        </SettingGroup>

        <SettingGroup title="Emails">
          <SwitchRow
            label="Email the hosts when someone RSVPs"
            value={event.email_host_on_rsvp}
            onChange={(on) => ({ emailHostOnRsvp: String(on) })}
          />
          <SwitchRow
            label="Email everyone going a reminder the day before"
            value={event.remind_day_before ?? true}
            onChange={(on) => ({ remindDayBefore: String(on) })}
          />
          <SwitchRow
            label="Keep emailing addresses that bounce"
            hint="Otherwise Regibee stops after an address bounces twice in a row."
            value={Boolean(event.retry_bounced_emails)}
            onChange={(on) => ({ retryBouncedEmails: String(on) })}
          />
        </SettingGroup>

        {exchangeHref && (
          <SettingGroup title="Gifts">
            <LinkRow label="Gift exchange" hint="Guests give gifts to each other." value="Off" href={exchangeHref} />
          </SettingGroup>
        )}
      </div>
      <aside className="flex flex-col gap-4">{hosts}</aside>
    </div>
  );
}
