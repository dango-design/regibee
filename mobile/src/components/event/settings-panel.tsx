// The Settings tab of an event's screen for its hosts: how guests RSVP, what
// they see, which emails go out and the gift exchange, with the hosts' card
// under them. A co-host who can only view sees the values, with nothing to tap.
//
// The event's own details and message are on the Overview, and its gift
// settings are on the Gifts tab. The website's EventSettingsPanel
// (src/components/event-settings-panel.tsx) has the same rows in the same
// words. Change both together. The gift exchange is one row here, which opens
// its part of the event form, as everything typed does in the app.

import type { ReactNode } from "react";
import { View } from "react-native";

import { GUEST_LIST_HINT, GUEST_LIST_WHEN, guestListGroups, guestListGroupsLabel } from "@shared/event-guest-list";
import { ADDRESS_HIDDEN_HINT, addressViewerChoices, JOIN_MODES, joinMode, joinModeHint } from "@shared/event-rsvp-rules";
import { rsvpReminderDays } from "@shared/event-updates";
import { EXCHANGE_KINDS, exchangeKind } from "@shared/events";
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
          label="People per RSVP"
          title="People per RSVP, including the guest"
          hint="Including the guest. You can give one guest a different number on the Guests tab."
          value={String(event.max_party_size)}
          options={partyLimitChoices(event.max_party_size).map((limit) => ({ value: String(limit), label: partyLimitText(limit) }))}
          settings={(value) => ({ maxPartySize: value })}
        />
        <SettingLink
          viewOnly={viewOnly}
          label="Guest limit"
          hint="Past it, people who say yes join a waitlist."
          value={event.capacity ? String(event.capacity) : "No limit"}
          onPress={() => onEdit("guestLimit")}
        />
        <SettingLink
          viewOnly={viewOnly}
          label="RSVP deadline"
          hint="The invitation says “Please reply by” this date. You choose whether each email does."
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
            label="Who sees the address and video link"
            hint={event.hide_address ? ADDRESS_HIDDEN_HINT : undefined}
            value={event.hide_address ? "guests" : "anyone"}
            options={addressViewerChoices(join)}
            settings={(who) => ({ hideAddress: String(who === "guests") })}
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
