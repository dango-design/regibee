// The Settings tab of an event's screen for its hosts: how guests RSVP, what
// they see and which emails go out, with the hosts' card under them. A co-host
// who can only view sees the values, with nothing to tap.
//
// The event's own details and message are on the Overview, and its gift
// settings are on the Gifts tab. A gift exchange has its own tab once there is
// one. Until then, the row here starts it. The website's EventSettingsPanel
// (src/components/event-settings-panel.tsx) has the same rows in the same
// words. Change both together.

import type { ReactNode } from "react";
import { View } from "react-native";

import { GUEST_LIST_WHEN, guestListGroups, guestListGroupsLabel } from "@shared/event-guest-list";
import { JOIN_MODES, joinMode } from "@shared/event-rsvp-rules";
import { rsvpReminderDays } from "@shared/event-updates";
import type { EventPageData } from "@shared/events-page-types";
import { partyLimitChoices, partyLimitText } from "@shared/party-limits";

import { SettingChoice, SettingGroup, SettingLink, SettingSwitch } from "@/components/event/setting-rows";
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
  onEdit,
  hosts,
}: {
  data: EventPageData;
  viewOnly: boolean;
  /** Room for the hosts' card in a column beside the rows. */
  wide: boolean;
  onEdit: (part: EventFormPart) => void;
  /** The hosts' card. */
  hosts: ReactNode;
}) {
  const { event, mealTrain } = data;
  const questionCount = data.questions.length;
  const join = joinMode(event);
  const row = { eventId: event.id, viewOnly };

  const rows = (
    <View style={{ gap: spacing.xl }}>
      <SettingGroup title="RSVPs">
        <SettingChoice
          {...row}
          label="Who can RSVP"
          title="Who can RSVP from the event link"
          hint={join === "ask" ? "You approve each person. Guests you invite with their own link don't ask." : undefined}
          value={join}
          options={JOIN_MODES}
          settings={(value) => ({ joinMode: value })}
        />
        <SettingChoice
          {...row}
          label="People per RSVP"
          title="People per RSVP, including the guest"
          hint="Including the guest."
          value={String(event.max_party_size)}
          options={partyLimitChoices(event.max_party_size).map((limit) => ({ value: String(limit), label: partyLimitText(limit) }))}
          settings={(value) => ({ maxPartySize: value })}
        />
        <SettingLink
          viewOnly={viewOnly}
          label="Guest limit"
          value={event.capacity ? String(event.capacity) : "No limit"}
          onPress={() => onEdit("guestLimit")}
        />
        <SettingLink
          viewOnly={viewOnly}
          label="Reply by"
          value={event.rsvp_by ? longDate(event.rsvp_by) : "Not set"}
          onPress={() => onEdit("replyBy")}
        />
        {event.rsvp_by ? (
          <SettingSwitch
            {...row}
            sub
            label="Close RSVPs after this date"
            value={Boolean(event.close_at_rsvp_by)}
            settings={(on) => ({ closeAtRsvpBy: String(on) })}
          />
        ) : null}
        {event.rsvp_by ? (
          <SettingSwitch
            {...row}
            sub
            label={`Remind guests who haven't replied, ${rsvpReminderDays(event) === 1 ? "the day" : `${rsvpReminderDays(event)} days`} before`}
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
          value={questionCount === 0 ? "None" : questionCount === 1 ? "1 question" : `${questionCount} questions`}
          onPress={() => onEdit("questions")}
        />
      </SettingGroup>

      <SettingGroup title="What guests see">
        <SettingSwitch
          {...row}
          label="Guests see the guest list"
          hint="Their names, to other guests on the list."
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
            label="When"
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
          <SettingSwitch
            {...row}
            label="Show the address and video link only to guests"
            value={Boolean(event.hide_address)}
            settings={(on) => ({ hideAddress: String(on) })}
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
          label="Email everyone going a reminder the day before"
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

      {data.exchange || mealTrain ? null : (
        <SettingGroup title="Gifts">
          <SettingLink
            viewOnly={viewOnly}
            label="Gift exchange"
            hint="Guests give gifts to each other."
            value="Off"
            onPress={() => onEdit("exchange")}
          />
        </SettingGroup>
      )}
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
