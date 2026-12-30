// The Settings tab of an event's screen for its hosts: how guests RSVP, what
// they see, which emails go out and the gift exchange, with the hosts' card
// under them. A co-host who can only view sees the values, with nothing to tap.
//
// The event's own details and message are on the Overview, and its gift
// settings are on the Gifts tab. The website's EventSettingsPanel
// (src/components/event-settings-panel.tsx) has the same rows in the same
// words. Change both together. The gift exchange is one row here, which opens
// its part of the event form, as everything typed does in the app. The
// Planning tab's switch is saved with the plan, not with the event's settings.

import { useState, type ReactNode } from "react";
import { View } from "react-native";

import { GUEST_LIST_HINT, GUEST_LIST_WHEN, guestListGroups, guestListGroupsLabel } from "@shared/event-guest-list";
import {
  ADDRESS_VIEWERS_HINT,
  addressViewerChoices,
  addressViewers,
  GUEST_LIMIT_HINT,
  JOIN_MODES,
  joinMode,
  joinModeHint,
  MAX_PEOPLE_HINT,
  RSVP_DEADLINE_HINT,
} from "@shared/event-rsvp-rules";
import { dateIn, dayBeforeDays, rsvpReminderDays } from "@shared/event-updates";
import { EXCHANGE_KINDS, exchangeKind } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { partyLimitChoices, partyLimitText } from "@shared/party-limits";

import { ActionSwitch, SettingChoice, SettingGroup, SettingLink, SettingSwitch } from "@/components/event/setting-rows";
import { useRunEventAction } from "@/lib/events-data";
import type { EventFormPart } from "@/lib/event-form-parts";
import { spacing } from "@/lib/theme";

function longDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function SettingsPanel({
  data,
  viewOnly,
  wide,
  plannedOnTab,
  onEdit,
  hosts,
}: {
  data: EventPageData;
  viewOnly: boolean;
  /** Room for the hosts' card in a column beside the rows. */
  wide: boolean;
  /** Whether anything is on the Planning tab, with changes that aren't saved yet. Null until it's opened. */
  plannedOnTab: boolean | null;
  onEdit: (part: EventFormPart) => void;
  /** The hosts' card. */
  hosts: ReactNode;
}) {
  const { event, mealTrain } = data;
  const reminderDays = dayBeforeDays(event, dateIn(event.time_zone, new Date()));
  const { run } = useRunEventAction();
  const questionCount = data.questions.length;
  const join = joinMode(event);
  const row = { eventId: event.id, viewOnly };
  // What the Planning tab had on it when it was hidden, until the page loads
  // something newer. The tab's last change may still be saving then.
  const [left, setLeft] = useState<{ page: boolean | undefined; planned: boolean } | null>(null);
  const planned =
    left && left.page === data.anythingPlanned
      ? left.planned
      : // An older server doesn't say. Its tab could mostly be hidden only once a plan was saved.
        (data.anythingPlanned ?? Boolean(data.plan || data.planHidden));

  const rows = (
    <View style={{ gap: spacing.xl }}>
      {viewOnly ? null : (
        <SettingGroup title="Invitation">
          <SettingLink
            viewOnly={viewOnly}
            label="Design"
            hint="The scene, colors, photo and fonts."
            value="Edit design"
            onPress={() => onEdit("invitation")}
          />
        </SettingGroup>
      )}

      <SettingGroup title="RSVPs">
        <SettingChoice
          {...row}
          label="Who can RSVP"
          title="Who can RSVP from the event link"
          hint={joinModeHint(join)}
          value={join}
          options={JOIN_MODES}
          settings={(value) => ({ joinMode: value })}
        />
        <SettingChoice
          {...row}
          label="Max people per RSVP"
          hint={MAX_PEOPLE_HINT}
          value={String(event.max_party_size)}
          options={partyLimitChoices(event.max_party_size).map((limit) => ({ value: String(limit), label: partyLimitText(limit) }))}
          settings={(value) => ({ maxPartySize: value })}
        />
        <SettingLink
          viewOnly={viewOnly}
          label="Event guest limit"
          hint={GUEST_LIMIT_HINT}
          value={event.capacity ? String(event.capacity) : "No limit"}
          onPress={() => onEdit("guestLimit")}
        />
        <SettingLink
          viewOnly={viewOnly}
          label="RSVP deadline"
          hint={RSVP_DEADLINE_HINT}
          value={event.rsvp_by ? longDate(event.rsvp_by) : "Not set"}
          onPress={() => onEdit("replyBy")}
        />
        {event.rsvp_by ? (
          <SettingSwitch
            {...row}
            sub
            label="Stop taking RSVPs after the deadline"
            hint="If it's off, guests can still reply or change their answer until the event."
            value={Boolean(event.close_at_rsvp_by)}
            settings={(on) => ({ closeAtRsvpBy: String(on) })}
          />
        ) : null}
        {event.rsvp_by ? (
          <SettingSwitch
            {...row}
            sub
            label={`Email guests who haven't replied, ${rsvpReminderDays(event) === 1 ? "the day" : `${rsvpReminderDays(event)} days`} before the deadline`}
            value={event.auto_rsvp_reminder ?? true}
            settings={(on) => ({ autoRsvpReminder: String(on) })}
          />
        ) : null}
        <SettingSwitch
          {...row}
          label="Ask how many children are coming"
          value={Boolean(event.ask_kids)}
          settings={(on) => ({ askKids: String(on) })}
        />
        <SettingLink
          viewOnly={viewOnly}
          label="Questions"
          hint="Asked with the RSVP, like meal choices or allergies."
          value={questionCount === 0 ? "None" : questionCount === 1 ? "1 question" : `${questionCount} questions`}
          onPress={() => onEdit("questions")}
        />
      </SettingGroup>

      <SettingGroup title="What guests see">
        <SettingSwitch
          {...row}
          label="Guests see the guest list"
          hint={GUEST_LIST_HINT}
          value={Boolean(event.show_guest_list)}
          settings={(on) => ({ showGuestList: String(on) })}
        />
        {event.show_guest_list ? (
          <SettingLink
            sub
            viewOnly={viewOnly}
            label="Who it lists"
            value={guestListGroupsLabel(guestListGroups(event))}
            onPress={() => onEdit("guestList")}
          />
        ) : null}
        {event.show_guest_list ? (
          <SettingChoice
            {...row}
            sub
            label="When guests see it"
            title="When guests see the guest list"
            value={event.guest_list_after_rsvp ? "after" : "before"}
            options={GUEST_LIST_WHEN}
            settings={(value) => ({ guestListAfterRsvp: String(value === "after") })}
          />
        ) : null}
        <SettingSwitch
          {...row}
          label="Guests can post comments on the invitation"
          value={Boolean(event.allow_comments)}
          settings={(on) => ({ allowComments: String(on) })}
        />
        {event.allow_comments && event.show_guest_list ? (
          <SettingSwitch
            {...row}
            sub
            label="Show RSVPs in the comments"
            value={event.feed_rsvps !== false}
            settings={(on) => ({ feedRsvps: String(on) })}
          />
        ) : null}
        {event.allow_comments ? (
          <SettingSwitch
            {...row}
            sub
            label="Show when comments were posted"
            value={event.feed_times !== false}
            settings={(on) => ({ feedTimes: String(on) })}
          />
        ) : null}
        {/* A meal train always hides its address until someone signs up. */}
        {mealTrain ? null : (
          <SettingChoice
            {...row}
            label="Who sees the full address"
            hint={ADDRESS_VIEWERS_HINT}
            value={addressViewers(event)}
            options={addressViewerChoices(join)}
            settings={(value) => ({ addressViewers: value })}
          />
        )}
      </SettingGroup>

      <SettingGroup title="Emails">
        <SettingSwitch
          {...row}
          label="Email the hosts when someone RSVPs"
          value={event.email_host_on_rsvp}
          settings={(on) => ({ emailHostOnRsvp: String(on) })}
        />
        <SettingSwitch
          {...row}
          label={`Email guests a reminder ${reminderDays === 1 ? "the day" : `${reminderDays} days`} before`}
          value={event.remind_day_before ?? true}
          settings={(on) => ({ remindDayBefore: String(on) })}
        />
        <SettingSwitch
          {...row}
          label="Keep emailing addresses that bounce"
          hint="Otherwise Regibee stops after an address bounces twice in a row."
          value={Boolean(event.retry_bounced_emails)}
          settings={(on) => ({ retryBouncedEmails: String(on) })}
        />
      </SettingGroup>

      {mealTrain ? null : (
        <SettingGroup title="Gifts">
          <SettingLink
            viewOnly={viewOnly}
            label="Gift exchange"
            hint="Guests give gifts to each other."
            value={data.exchange ? (EXCHANGE_KINDS.find((kind) => kind.value === exchangeKind(data.exchange))?.label ?? "On") : "Off"}
            onPress={() => onEdit("exchange")}
          />
        </SettingGroup>
      )}

      {/* An older server, and the demo, send no plan at all. */}
      {data.plan !== undefined ? (
        <SettingGroup title="Planning">
          <ActionSwitch
            viewOnly={viewOnly}
            label="Planning tab"
            hint={(on) => (on ? "Turning it off keeps your plan." : planned ? "Your plan is saved. Turn this on to see it again." : "A theme, to-dos, supplies, a schedule and costs.")}
            value={Boolean(data.plan)}
            save={(on) => {
              setLeft(on || plannedOnTab === null ? null : { page: data.anythingPlanned, planned: plannedOnTab });
              return run("eventPlanning.showPlanningTab", event.id, on);
            }}
          />
        </SettingGroup>
      ) : null}
    </View>
  );

  if (!wide) {
    return (
      <View style={{ gap: spacing.xl }}>
        {rows}
        {hosts}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", gap: spacing.xl, alignItems: "flex-start" }}>
      <View style={{ flex: 1, minWidth: 0 }}>{rows}</View>
      <View style={{ width: 320 }}>{hosts}</View>
    </View>
  );
}
