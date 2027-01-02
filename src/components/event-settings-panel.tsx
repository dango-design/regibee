"use client";

// The Settings tab of an event's host page: how guests RSVP, what they see,
// which emails go out, the gift exchange and the Planning tab, with the hosts' card beside it.
// Each row changes in place (src/components/setting-rows.tsx). A co-host who
// can only view, and the support team, see the values with nothing to change.
//
// The event's own details, like its name, date and message, are on the
// Overview, and its gift settings are on the Gifts tab. The invitation's
// design has one row here, which opens the designer.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DeadlineEditor,
  DrawDateEditor,
  ExchangeBudgetEditor,
  GuestLimitEditor,
  GuestListGroupsEditor,
  QuestionsEditor,
} from "@/components/event-setting-editors";
import {
  ChoiceRow,
  EditRow,
  ExchangeSettingsProvider,
  LinkRow,
  SettingGroup,
  SwitchRow,
  useEventSettings,
  type SaveExchangeAction,
} from "@/components/setting-rows";
import { answerFrom } from "@/lib/action-answer";
import { showPlanningTab } from "@/lib/actions/event-planning";
import { GUEST_LIST_HINT, GUEST_LIST_WHEN, guestListGroups, guestListGroupsLabel } from "@/lib/event-guest-list";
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
} from "@/lib/event-rsvp-rules";
import { SETTINGS_PART } from "@/lib/event-tabs";
import { dateIn, dayBeforeDays, rsvpReminderDays } from "@/lib/event-updates";
import { EXCHANGE_KINDS, exchangeKind, type EventDetails } from "@/lib/events";
import { ADDRESS_AUDIENCES, addressAudience } from "@/lib/exchange-addresses";
import type { SavedExchange } from "@/lib/exchange-settings";
import { partyLimitChoices, partyLimitText } from "@/lib/party-limits";
import { storedQuestions } from "@/lib/rsvp-questions";
import { addSavedEdits, pendingEdits, withSavedEdits, type SavedEdits } from "@/lib/saved-edits";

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
  | "address_after_rsvp"
  | "show_guest_list"
  | "guest_list_shows"
  | "guest_list_groups"
  | "guest_list_after_rsvp"
  | "allow_comments"
  | "allow_photos"
  | "feed_rsvps"
  | "feed_times"
  | "email_host_on_rsvp"
  | "remind_day_before"
  | "day_before_days"
  | "event_date"
  | "time_zone"
  | "retry_bounced_emails"
>;

/** The event's Planning tab: whether it's on the page, and whether anything is saved on its plan. */
export interface PlanningTab {
  shown: boolean;
  planned: boolean;
}

export type ShowPlanningAction = (eventId: string, shown: boolean) => Promise<{ error: string | null }>;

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
  exchange,
  saveExchangeAction,
  planning,
  showPlanningAction,
  designHref,
  hosts,
}: {
  event: SettingsEvent & { id: string };
  /** How many guests answered each question, for the warning before one is removed. */
  answerCounts?: Record<string, number>;
  /** A meal train always hides its address until someone signs up, so there's no choice to show. */
  mealTrain: boolean;
  exchange: SavedExchange | null;
  /** The demo passes its own. */
  saveExchangeAction?: SaveExchangeAction;
  /** Without it, there's no row for the Planning tab, as on the demo page. */
  planning?: PlanningTab;
  /** The demo passes its own. */
  showPlanningAction?: ShowPlanningAction;
  /** Opens the invitation designer. Null for someone who can't change it. */
  designHref: string | null;
  /** The hosts' card. */
  hosts: ReactNode;
}) {
  const event = useEventSettings().shown(saved);
  const reminderDays = dayBeforeDays(event, dateIn(event.time_zone, new Date()));
  const questions = storedQuestions(event.rsvp_questions);
  const join = joinMode(event);
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-8">
        {designHref && (
          <SettingGroup title="Invitation">
            <LinkRow label="Design" hint="The scene, colors, photo and fonts." action="Edit design" href={designHref} />
          </SettingGroup>
        )}

        <SettingGroup title="RSVPs" part={SETTINGS_PART.rsvps}>
          <ChoiceRow
            label="Who can RSVP"
            hint={joinModeHint(join)}
            value={join}
            options={JOIN_MODES}
            onChange={(joinMode) => ({ joinMode })}
          />
          <ChoiceRow
            label="Max people per RSVP"
            hint={MAX_PEOPLE_HINT}
            value={String(event.max_party_size)}
            options={partyLimitChoices(event.max_party_size).map((limit) => ({
              value: String(limit),
              label: partyLimitText(limit),
            }))}
            onChange={(maxPartySize) => ({ maxPartySize })}
          />
          <EditRow
            label="Event guest limit"
            hint={GUEST_LIMIT_HINT}
            value={event.capacity ? String(event.capacity) : "No limit"}
            editor={(onDone) => <GuestLimitEditor capacity={event.capacity ?? null} onDone={onDone} />}
          />
          <EditRow
            label="RSVP deadline"
            hint={RSVP_DEADLINE_HINT}
            value={event.rsvp_by ? longDate(event.rsvp_by) : "Not set"}
            editor={(onDone) => <DeadlineEditor rsvpBy={event.rsvp_by} onDone={onDone} />}
          />
          {event.rsvp_by && (
            <>
              <SwitchRow
                sub
                label="Stop taking RSVPs after the deadline"
                hint="If it's off, guests can still reply or change their answer until the event."
                value={Boolean(event.close_at_rsvp_by)}
                onChange={(on) => ({ closeAtRsvpBy: String(on) })}
              />
              <SwitchRow
                sub
                label={`Email guests who haven't replied, ${rsvpReminderDays(event) === 1 ? "the day" : `${rsvpReminderDays(event)} days`} before the deadline`}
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
            hint="Asked with the RSVP, like meal choices or allergies."
            wide
            value={
              questions.length === 0 ? "None" : questions.length === 1 ? "1 question" : `${questions.length} questions`
            }
            editor={(onDone) => <QuestionsEditor questions={questions} answerCounts={answerCounts} onDone={onDone} />}
          />
        </SettingGroup>

        <SettingGroup title="What guests see">
          <SwitchRow
            label="Guests see the guest list"
            hint={GUEST_LIST_HINT}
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
                label="When guests see it"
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
          <SwitchRow
            label="Photo album"
            hint={
              event.allow_photos
                ? "Guests add photos from the day of the event. Turning it off hides them."
                : "Guests add their photos of the event, for guests and hosts to see."
            }
            value={Boolean(event.allow_photos)}
            onChange={(on) => ({ allowPhotos: String(on) })}
          />
          {!mealTrain && (
            <ChoiceRow
              label="Who sees the full address"
              hint={ADDRESS_VIEWERS_HINT}
              value={addressViewers(event)}
              options={addressViewerChoices(join)}
              onChange={(addressViewers) => ({ addressViewers })}
            />
          )}
        </SettingGroup>

        <SettingGroup title="Emails" part={SETTINGS_PART.emails}>
          <SwitchRow
            label="Email the hosts when someone RSVPs"
            value={event.email_host_on_rsvp}
            onChange={(on) => ({ emailHostOnRsvp: String(on) })}
          />
          <SwitchRow
            label={`Email guests a reminder ${reminderDays === 1 ? "the day" : `${reminderDays} days`} before`}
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

        {/* A meal train has no get-together to give gifts at. */}
        {!mealTrain && (
          <ExchangeSettingsProvider eventId={event.id} exchange={exchange} saveAction={saveExchangeAction}>
            <ExchangeRows exchange={exchange} />
          </ExchangeSettingsProvider>
        )}

        {planning && (
          <SettingGroup title="Planning">
            <PlanningRow eventId={event.id} planning={planning} showAction={showPlanningAction} />
          </SettingGroup>
        )}
      </div>
      <aside className="flex flex-col gap-4">{hosts}</aside>
    </div>
  );
}

function planningHint({ shown, planned }: PlanningTab): string {
  if (shown) return "Turning it off keeps your plan.";
  return planned ? "Your plan is saved. Turn this on to see it again." : "A theme, to-dos, supplies, a schedule and costs.";
}

/** Shows or hides the Planning tab for every host. It's saved with the plan, not with the event's settings. */
function PlanningRow({
  eventId,
  planning: { shown, planned },
  showAction = showPlanningTab,
}: {
  eventId: string;
  planning: PlanningTab;
  showAction?: ShowPlanningAction;
}) {
  const { plannedOnTab } = useEventSettings();
  const page = useMemo(() => ({ shown, planned }), [shown, planned]);
  // What was just saved, until the refreshed page brings it.
  const [edits, setEdits] = useState<SavedEdits>({});
  useEffect(() => setEdits((current) => pendingEdits(page, current)), [page]);
  const now = withSavedEdits(page, edits);
  return (
    <SwitchRow
      label="Planning tab"
      hint={planningHint(now)}
      value={now.shown}
      onSave={async (on) => {
        // Read before saving, since hiding the tab takes it off the page. The
        // tab may hold a change the page's data doesn't have yet.
        const onTab = plannedOnTab.current ?? planned;
        const result = await answerFrom(showAction(eventId, on));
        if (result.error) return result.error;
        setEdits((current) => addSavedEdits(current, page, { shown: on, planned: onTab }));
        return null;
      }}
    />
  );
}

/** The gift exchange, on or off, and how it works. Who's in it and the draw are on its own tab. */
function ExchangeRows({ exchange: saved }: { exchange: SavedExchange | null }) {
  const { exchange } = useEventSettings().shown({ exchange: saved });
  const kind = exchangeKind(exchange);
  const drawn = Boolean(exchange?.drawn_at);
  return (
    <SettingGroup title="Gifts" part={SETTINGS_PART.exchange}>
      <SwitchRow
        label="Gift exchange"
        hint={
          drawn
            ? "Names have been drawn. To turn this off, undo the draw on the Gift exchange tab."
            : !exchange
              ? "Guests give gifts to each other."
              : kind === "draw"
                ? "Draw the names on the Gift exchange tab."
                : "See who's taking part on the Gift exchange tab."
        }
        value={exchange !== null}
        locked={drawn}
        askBeforeOff={{
          title: "Turn off the gift exchange?",
          description: "Guests won't see it on the invitation anymore. Its budget and other settings are deleted.",
          confirmLabel: "Turn off",
        }}
        onChange={(on) => ({ exchangeEnabled: String(on) })}
      />
      {exchange && (
        <>
          <ChoiceRow
            sub
            label="How it works"
            hint={EXCHANGE_KINDS.find((option) => option.value === kind)?.hint}
            value={kind}
            options={EXCHANGE_KINDS.map(({ value, label }) => ({ value, label }))}
            locked={drawn}
            onChange={(exchangeKind) => ({ exchangeKind })}
          />
          <EditRow
            sub
            label={kind === "everyone" ? "Budget per gift" : "Budget"}
            value={exchange.budget ?? "Not set"}
            editor={(onDone) => <ExchangeBudgetEditor budget={exchange.budget} onDone={onDone} />}
          />
          {kind === "draw" && !drawn && (
            <EditRow
              sub
              label="Draw names by"
              hint="Guests see this date on the invitation. You still draw the names yourself."
              value={exchange.draw_by ? longDate(exchange.draw_by) : "Not set"}
              editor={(onDone) => <DrawDateEditor drawBy={exchange.draw_by} onDone={onDone} />}
            />
          )}
          {kind === "draw" && (
            <SwitchRow
              sub
              label="People in the same family can draw each other"
              value={Boolean(exchange.family_can_draw)}
              onChange={(on) => ({ exchangeFamilyCanDraw: String(on) })}
            />
          )}
          <SwitchRow
            sub
            label="Gifts are mailed, with no get-together"
            hint={
              kind === "draw"
                ? "Guests give a shipping address. Only the person who draws them sees it."
                : "Guests give a shipping address."
            }
            value={exchange.mailed}
            onChange={(on) => ({ exchangeMailed: String(on) })}
          />
          {kind === "everyone" && exchange.mailed && (
            <ChoiceRow
              sub
              label="Who sees each guest's address"
              value={addressAudience(exchange)}
              options={ADDRESS_AUDIENCES.map(({ value, label }) => ({ value, label }))}
              onChange={(exchangeAddresses) => ({ exchangeAddresses })}
            />
          )}
        </>
      )}
    </SettingGroup>
  );
}
