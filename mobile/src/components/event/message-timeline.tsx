// The Messages tab of an event's screen: every email to guests on one
// timeline, from the invitation to the event (@shared/message-timeline). It
// opens newest first: the event, then suggestions, the reminders Regibee sends
// by itself, scheduled emails and drafts, then "Today" and what went out. A
// button turns it around. "New message" asks what
// it's for, then opens the composer (src/app/event-send.tsx) with the guests
// already chosen. The website's MessageTimeline
// (src/components/message-timeline.tsx) has the same rows in the same words.
// Change both together.
//
// Every email is a card, and a tap opens it: a sent or scheduled one with who
// got it, and a reminder Regibee sends by itself in its editor. A message the
// host sent also shows on the invitation, and its "…" menu edits or deletes it
// there. Each row's buttons follow the host's role (@shared/event-host-roles): a
// co-host who can only view sees every row, with nothing to change.
//
// The demo has no composer, so "New message" opens the small form in
// message-guests.tsx. So does a message on a server that can't write one in
// the composer yet (canComposeMessages).

import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";

import { canAddGuests, canChangeGuest, canEditEvent, canManageGuests, pageRole } from "@shared/event-host-roles";
import {
  defaultGroup,
  defaultSendSubject,
  mayWriteSend,
  sendAudience,
  sendPurposes,
  SEND_PURPOSES,
  type EventSendSummary,
  type SendPurpose,
} from "@shared/event-sends";
import { deleteUpdateText, reachesNobody, remindableGuests, updateNoun, updateReachText, type EventMessage } from "@shared/event-updates";
import { formatShortEventDate } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { canEmail } from "@shared/guest-emails";
import {
  automaticWords,
  invitationSending,
  invitedLine,
  messageTimeline,
  sendTitle,
  shownTimeline,
  suggestionWords,
  TIMELINE_ORDERS,
  type InvitationsItem,
  type TimelineItem,
  type TimelineOrder,
} from "@shared/message-timeline";
import { recipientsLine, sendOutcome } from "@shared/recipients";

import { ChoiceSheet } from "@/components/choice-sheet";
import { ConfirmDelete } from "@/components/confirm-delete";
import { MessageGuestsForm } from "@/components/event/message-guests";
import { HeaderMenu, type HeaderMenuChoice } from "@/components/header-menu";
import { Icon, type IconName } from "@/components/icon";
import { showToast } from "@/components/toast";
import { Button, Card, haptic, Pill, Text } from "@/components/ui";
import { form } from "@/lib/api";
import { errorMessage } from "@/lib/data";
import {
  allSends,
  canComposeMessages,
  formatDay,
  formatSendTime,
  MESSAGE_KIND_LABELS,
  messageReach,
  messageTo,
  openComposer,
  sendWho,
  timelineSignup,
} from "@/lib/event-sends-data";
import { useRunEventAction } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** "Mar 6" from a YYYY-MM-DD day, with no weekday. */
const shortDate = (date: string) => formatShortEventDate(date).replace(/^\w+, /, "");

/** "Wed, Mar 11" from a time, where the host is. */
const weekdayOf = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

const PURPOSE_ICONS: Record<SendPurpose, IconName> = {
  invitation: "mail",
  reminder: "bell",
  signup: "checklist",
  message: "chat",
  save_the_date: "calendar",
};

export function MessageTimeline({ data }: { data: EventPageData }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const { event, guests, messages, sendSetup: setup } = data;
  const sends = allSends(data);
  const composes = canComposeMessages(data);
  const [choosing, setChoosing] = useState(false);
  // The small message form, where the composer can't write one.
  const [writing, setWriting] = useState(false);
  const [allShown, setAllShown] = useState(false);
  const [order, setOrder] = useState<TimelineOrder>("newest");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<EventMessage | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // A co-host who can only add guests emails the guests they added, and changes
  // only their own drafts and scheduled emails. Messages take a host who manages
  // every guest, and the reminders Regibee sends by itself one who can edit.
  const role = pageRole(data);
  const managesAll = canManageGuests(role);
  const canWrite = canAddGuests(role) && !event.cancelled_at;
  const canEdit = canEditEvent(role) && !event.cancelled_at;
  const canChange = (send: EventSendSummary) => canAddGuests(role) && send.can_change !== false;
  const timeline = messageTimeline({
    event,
    guests,
    sends,
    messages,
    signup: timelineSignup(data),
    mailedExchange: Boolean(data.exchange?.mailed),
    // They count the whole guest list.
    noSuggestions: !composes || !managesAll,
  });

  async function attempt(action: () => Promise<unknown>, done: string, undo?: () => void) {
    setWorking(true);
    setError(null);
    try {
      await action();
      haptic("success");
      showToast(undo ? { message: done, action: { label: "Undo", onPress: undo } } : done);
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  }

  // ── Opening the composer ───────────────────────────────────

  // Guests an invitation can email who haven't had one, sent or scheduled.
  const scheduled = new Set(
    sends.filter((s) => s.kind === "invitation" && (s.status === "scheduled" || s.status === "sending")).flatMap((s) => s.guestIds),
  );
  const invitable = sendAudience(
    "invitation",
    guests.filter((g) => g.rsvp_status === "pending" && !g.invited_at && !scheduled.has(g.id)),
    undefined,
    guests,
  ).send;
  const toInvite = invitable.filter((g) => canChangeGuest(role, g));

  function write(purpose: SendPurpose, sendOn: string | null = null) {
    if (!setup || (purpose === "message" && !composes)) {
      setWriting(true);
      return;
    }
    if (purpose === "signup") {
      openComposer(event.id, "message", [], { to: { group: "no_signup", tagId: null }, signup: true, sendOn });
      return;
    }
    const picked = {
      invitation: toInvite,
      save_the_date: toInvite.filter((g) => !g.save_the_date_at),
      // An older server can't send to a group, so it gets the guests there are now.
      // A group holds every host's guests, so someone who can't email them all gets their own.
      reminder:
        composes && managesAll
          ? []
          : remindableGuests(
              guests.filter((g) => canChangeGuest(role, g)),
              undefined,
              canEmail,
            ),
      message: [],
    }[purpose];
    openComposer(event.id, purpose, picked.map((g) => g.id), { to: composes && managesAll ? defaultGroup(purpose, guests) : null, sendOn });
  }

  const openDraft = (send: EventSendSummary) => openComposer(event.id, send.kind, send.guestIds, { draftId: send.id });
  const seeSend = (send: EventSendSummary) => router.push({ pathname: "/event-email", params: { eventId: event.id, sendId: send.id } });
  const seeMessage = (message: EventMessage) =>
    router.push({ pathname: "/event-email", params: { eventId: event.id, messageId: message.id } });
  const subjectOf = (send: EventSendSummary) => send.content.subject || defaultSendSubject(send.kind, event.title);

  // ── Rows ───────────────────────────────────────────────────

  /** Edit and Delete for a message on the invitation. The emails stay as they were sent. */
  function updateMenu(message: EventMessage | null, fromSend: boolean): HeaderMenuChoice[] {
    const reach = message && messageReach(message, data);
    if (!message || !reach || !managesAll) return [];
    const gone = reachesNobody(reach);
    return [
      // New words for an automatic update nobody sees would change nothing.
      ...(message.kind === "change" && gone
        ? []
        : [
            {
              label: "Edit",
              icon: "edit" as const,
              onPress: () => router.push({ pathname: "/event-message-edit", params: { eventId: event.id, messageId: message.id } }),
            },
          ]),
      // A send keeps its row, so deleting a message nobody sees would do nothing.
      ...(fromSend && gone
        ? []
        : [
            {
              label: "Delete",
              icon: "trash" as const,
              destructive: true,
              onPress: () => {
                setDeleteError(null);
                setDeleting(message);
              },
            },
          ]),
    ];
  }

  function sendMenu(send: EventSendSummary): HeaderMenuChoice[] {
    if (!canChange(send)) return [];
    if (send.status === "draft") {
      return [
        {
          label: "Delete draft",
          icon: "trash",
          destructive: true,
          // Nobody got it, so it only says the draft won't go.
          onPress: () =>
            Alert.alert("Delete this draft?", "It won't be sent.", [
              { text: "Cancel", style: "cancel" },
              {
                text: "Delete draft",
                style: "destructive",
                onPress: () => attempt(() => run("eventSends.deleteSendDraft", event.id, send.id), "Draft deleted"),
              },
            ]),
        },
      ];
    }
    if (send.status !== "scheduled") return [];
    return [
      // An older server saves a changed one as a second send, so there it can only go back to being a draft.
      ...(composes ? [{ label: "Edit", icon: "edit" as const, onPress: () => openDraft(send) }] : []),
      {
        label: "Don't send, keep as a draft",
        icon: "undo",
        onPress: () => attempt(() => run("eventSends.cancelEventSend", event.id, send.id), "It won't go. It's a draft now."),
      },
    ];
  }

  function sendRow(send: EventSendSummary, message: EventMessage | null): RowProps {
    const subject = subjectOf(send);
    const draft = send.status === "draft";
    const sent = send.status === "sent";
    const waiting = !draft && !sent;
    const reach = message && messageReach(message, data);
    return {
      date: draft ? null : sent ? formatDay(send.sentAt ?? send.createdAt) : send.sendAt ? weekdayOf(send.sendAt) : "Now",
      icon: draft ? "edit" : waiting ? "clock" : "checkCircle",
      tone: sent ? "done" : waiting ? "on" : "quiet",
      title: sendTitle(send, subject),
      badge: draft ? { label: "Draft" } : waiting ? { label: send.status === "sending" ? "Sending…" : "Scheduled", on: true } : undefined,
      lines: [
        // The host's own subject tells two reminders apart. A message's is its title.
        send.kind !== "message" && send.content.subject ? subject : null,
        sendWho(send, data),
        waiting && send.sendAt ? `Goes ${formatSendTime(send.sendAt)}` : null,
        send.automatic ? "Sent by Regibee before the RSVP deadline" : null,
        [sent && send.sentCount > 0 ? sendOutcome(send) : "", reach ? updateReachText(reach) : ""].filter(Boolean).join(" · "),
      ],
      error: sent ? send.error : null,
      onOpen: draft ? (canWrite && canChange(send) && setup ? () => openDraft(send) : undefined) : () => seeSend(send),
      opens: draft ? "Opens the draft" : "Opens the email",
      menu: sent ? updateMenu(message, true) : sendMenu(send),
    };
  }

  function automaticRow(item: Extract<TimelineItem, { type: "automatic" }>): RowProps {
    const words = automaticWords(item, event);
    const reply = item.id === "reply_reminder";
    // Settings has the same two switches, and saves them the same way.
    const set = (on: boolean) =>
      attempt(
        () => run("events.updateEventSettings", event.id, form(reply ? { autoRsvpReminder: String(on) } : { remindDayBefore: String(on) })),
        on ? "Reminder turned on" : "Reminder turned off",
      );
    const edit = () =>
      reply
        ? openComposer(event.id, "reminder", [], { automatic: true })
        : router.push({ pathname: "/event-day-before", params: { eventId: event.id } });
    const name = words.title.toLowerCase();
    return {
      date: formatShortEventDate(item.date),
      icon: item.on ? "bell" : "bellOff",
      tone: item.on ? "on" : "quiet",
      title: words.title,
      badge: item.on ? { label: "Automatic", on: true } : { label: "Off" },
      lines: [words.who, words.why, !reply && event.day_before_note ? `Your note: ${event.day_before_note}` : null],
      onOpen: canEdit && composes ? edit : undefined,
      opens: "Opens the reminder",
      button: !canEdit
        ? undefined
        : !item.on
          ? { title: "Turn on", label: `Turn on ${name}`, onPress: () => void set(true) }
          : composes
            ? { title: "Edit", label: `Edit ${name}`, onPress: edit }
            : undefined,
      menu: canEdit && item.on ? [{ label: "Turn off", icon: "bellOff", onPress: () => void set(false) }] : [],
    };
  }

  function suggestionRow(item: Extract<TimelineItem, { type: "suggestion" }>): RowProps {
    const words = suggestionWords(item);
    const purpose: SendPurpose = item.id === "reply_reminder" ? "reminder" : item.id;
    const dismiss = (dismissed: boolean) => run("eventSends.dismissSuggestion", event.id, item.id, dismissed);
    return {
      date: item.date ? `Around ${shortDate(item.date)}` : "Now",
      icon: "notYet",
      tone: "quiet",
      title: words.title,
      badge: { label: "Suggested" },
      lines: [words.who, words.why],
      button: canWrite ? { title: "Write", label: `Write ${words.title.toLowerCase()}`, onPress: () => write(purpose, item.date) } : undefined,
      menu:
        canEdit && item.id !== "invitation"
          ? [
              {
                label: "Remove suggestion",
                icon: "close",
                onPress: () =>
                  attempt(
                    () => dismiss(true),
                    "Suggestion removed",
                    () => void attempt(() => dismiss(false), "Suggestion back"),
                  ),
              },
            ]
          : [],
    };
  }

  function row(item: TimelineItem, last: boolean): ReactNode {
    switch (item.type) {
      case "invitations":
        return (
          <InvitationsRow
            key={item.id}
            last={last}
            item={item}
            data={data}
            subjectOf={subjectOf}
            onOpen={seeSend}
            onInvite={canWrite && setup && toInvite.length > 0 ? () => write("invitation") : undefined}
            inviting={toInvite.length}
            emailable={invitable.length}
          />
        );
      case "send":
        return <Row key={item.id} last={last} working={working} {...sendRow(item.send, item.message)} />;
      case "message": {
        const { message } = item;
        const reach = messageReach(message, data);
        return (
          <Row
            key={item.id}
            last={last}
            working={working}
            date={formatDay(message.created_at)}
            icon="checkCircle"
            tone="done"
            title={message.kind === "reminder" ? MESSAGE_KIND_LABELS.reminder : message.subject}
            lines={[
              message.kind === "change" ? "Sent by Regibee when the details changed" : null,
              capital(messageTo(message, guests)),
              reach && updateReachText(reach),
            ]}
            onOpen={() => seeMessage(message)}
            menu={updateMenu(message, false)}
          />
        );
      }
      case "automatic":
        return <Row key={item.id} last={last} working={working} {...automaticRow(item)} />;
      case "suggestion":
        return <Row key={`suggestion-${item.id}`} last={last} working={working} {...suggestionRow(item)} />;
      case "event":
        return <Row key={item.id} date={formatShortEventDate(item.date)} icon="calendar" tone="on" title={event.title} last={last} />;
    }
  }

  const newest = order === "newest";
  const { past, upcoming, folded } = shownTimeline(timeline, order, allShown);
  const other = TIMELINE_ORDERS[order].other;

  const earlier =
    folded > 0 ? (
      <Button
        title={`Show ${plural(folded, "earlier message", "earlier messages")}`}
        size="small"
        variant="ghost"
        onPress={() => setAllShown(true)}
        style={{ alignSelf: "flex-start", marginBottom: newest ? 0 : spacing.sm }}
      />
    ) : null;
  const sentRows =
    newest && past.length === 0 ? (
      <Text variant="subhead" tone="tertiary">
        Nothing sent yet.
      </Text>
    ) : (
      past.map((item, i) => row(item, newest && i === past.length - 1))
    );
  const nextRows =
    upcoming.length > 0 ? (
      upcoming.map((item, i) => row(item, !newest && i === upcoming.length - 1))
    ) : (
      <Text variant="subhead" tone="tertiary" style={newest ? { marginBottom: spacing.lg } : undefined}>
        Nothing is scheduled.
      </Text>
    );
  // A server from before the composer wrote messages has no sign-up reminder either.
  const purposes = !setup
    ? []
    : composes
      ? sendPurposes(setup.details, role)
      : SEND_PURPOSES.filter((p) => p.id !== "signup" && mayWriteSend(role, { kind: p.id }));

  return (
    <Card>
      <View style={styles.heading}>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1 }}>
          Messages
        </Text>
        {canWrite && !writing && (setup || managesAll) ? (
          <Button title="New message" icon="add" size="small" onPress={() => (setup ? setChoosing(true) : setWriting(true))} />
        ) : null}
      </View>
      {writing && canWrite && managesAll ? <MessageGuestsForm data={data} onClose={() => setWriting(false)} /> : null}
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      {timeline.past.length + timeline.upcoming.length > 1 ? (
        <Button
          title={TIMELINE_ORDERS[order].label}
          icon="sort"
          size="small"
          variant="secondary"
          accessibilityLabel={`${TIMELINE_ORDERS[order].label}. Show ${TIMELINE_ORDERS[other].label.toLowerCase()}`}
          onPress={() => setOrder(other)}
          style={{ alignSelf: "flex-start" }}
        />
      ) : null}

      <View>
        {newest ? null : earlier}
        {newest ? nextRows : sentRows}
        <View style={styles.today}>
          <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
            Today, {shortDate(timeline.today)}
          </Text>
          <View style={[styles.todayLine, { backgroundColor: theme.tint }]} />
        </View>
        {newest ? sentRows : nextRows}
        {newest ? earlier : null}
      </View>

      <ChoiceSheet
        visible={choosing}
        onClose={() => setChoosing(false)}
        title="New message"
        choices={purposes.map((purpose) => ({
          key: purpose.id,
          label: purpose.label,
          detail: purpose.hint,
          leading: <Icon name={PURPOSE_ICONS[purpose.id]} size={20} color={theme.tint} />,
          onPress: () => write(purpose.id),
        }))}
      />
      <DeleteMessage
        message={deleting}
        data={data}
        working={working}
        error={deleteError}
        onClose={() => setDeleting(null)}
        onConfirm={async (message) => {
          setWorking(true);
          setDeleteError(null);
          try {
            await run("eventMessages.deleteEventUpdate", event.id, message.id);
            haptic("success");
            showToast(updateNoun(message.kind) === "message" ? "Message deleted" : "Update deleted");
            setDeleting(null);
          } catch (e) {
            setDeleteError(errorMessage(e));
          } finally {
            setWorking(false);
          }
        }}
      />
    </Card>
  );
}

function DeleteMessage({
  message,
  data,
  working,
  error,
  onClose,
  onConfirm,
}: {
  message: EventMessage | null;
  data: EventPageData;
  working: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (message: EventMessage) => void;
}) {
  const reach = message && messageReach(message, data);
  const noun = message ? updateNoun(message.kind) : "message";
  return (
    <ConfirmDelete
      visible={message !== null}
      onClose={onClose}
      title={`Delete this ${noun}?`}
      message={message && reach ? deleteUpdateText(message, reach) : ""}
      phrase={null}
      confirmLabel={`Delete ${noun}`}
      working={working}
      error={error}
      onConfirm={() => message && onConfirm(message)}
    />
  );
}

interface RowProps {
  /** Above the title. A draft has no day yet. */
  date: string | null;
  icon: IconName;
  /** "done" went out, "on" will go by itself, "quiet" won't go until the host does something. */
  tone: "done" | "on" | "quiet";
  title: string;
  badge?: { label: string; on?: boolean };
  lines?: (string | null | false | undefined)[];
  error?: string | null;
  /** Left out, the row is only text. */
  onOpen?: () => void;
  /** What a tap does, for screen readers. */
  opens?: string;
  /** Under the words. `label` is what screen readers say. */
  button?: { title: string; label: string; onPress: () => void };
  menu?: HeaderMenuChoice[];
}

/**
 * One row: what it is, with a line joining it to the next. One that opens
 * something is a card, and a tap on the words opens it. The buttons sit beside and under that part, not inside it:
 * the system draws the "…" menu, so a tappable row around it would take its
 * taps too.
 */
function Row({
  date,
  icon,
  tone,
  title,
  badge,
  lines = [],
  error,
  onOpen,
  opens = "Opens the email",
  button,
  menu = [],
  working = false,
  children,
  last = false,
}: RowProps & { working?: boolean; children?: ReactNode; last?: boolean }) {
  const theme = useTheme();
  const text = (
    <>
      {date ? (
        <Text variant="footnote" tone="tertiary">
          {date}
        </Text>
      ) : null}
      <View style={styles.title}>
        <Text variant="callout" style={{ fontWeight: "600", flexShrink: 1 }}>
          {title}
        </Text>
        {badge ? <Pill label={badge.label} tone={badge.on ? "tint" : "neutral"} /> : null}
      </View>
      {lines.map((line) =>
        line ? (
          <Text key={line} variant="footnote" tone="secondary">
            {line}
          </Text>
        ) : null,
      )}
      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : null}
    </>
  );
  return (
    <View style={styles.row}>
      <View style={styles.rail}>
        <Icon name={icon} size={18} color={tone === "done" ? theme.success : tone === "on" ? theme.tint : theme.textTertiary} />
        {last ? null : <View style={[styles.line, { backgroundColor: theme.border }]} />}
      </View>
      <View
        style={[
          styles.card,
          { borderColor: onOpen || children ? theme.border : "transparent", marginBottom: last ? 0 : spacing.md },
        ]}
      >
        <View style={styles.top}>
          <View style={styles.words}>
            {onOpen ? (
              <Pressable
                accessibilityRole="button"
                accessibilityHint={opens}
                onPress={() => {
                  haptic();
                  onOpen();
                }}
                style={({ pressed }) => ({ gap: 2, opacity: pressed ? 0.6 : 1 })}
              >
                {text}
              </Pressable>
            ) : (
              // One stop for screen readers, like a row that opens.
              <View accessible style={{ gap: 2 }}>
                {text}
              </View>
            )}
            {button ? (
              <Button
                title={button.title}
                accessibilityLabel={button.label}
                size="small"
                variant="secondary"
                disabled={working}
                onPress={button.onPress}
                style={styles.button}
              />
            ) : null}
          </View>
          {menu.length > 0 && !working ? (
            <HeaderMenu size="small" accessibilityLabel={`More actions for "${title}"`} title={title} choices={menu} />
          ) : null}
        </View>
        {children}
      </View>
    </View>
  );
}

/** Names on a row before "and 12 others", as on the website. */
const NAMES_SHOWN = 5;

/**
 * Every invitation in one card, since a host often sends them a few at a time.
 * Each sending is a row of its own, with who got it, that opens its email.
 * Guests invited another way are the last row, and a tap lists them all. With
 * one sending and nobody else, the whole card opens it.
 */
function InvitationsRow({
  item,
  data,
  subjectOf,
  onOpen,
  onInvite,
  inviting,
  emailable,
  last,
}: {
  item: InvitationsItem;
  data: EventPageData;
  subjectOf: (send: EventSendSummary) => string;
  onOpen: (send: EventSendSummary) => void;
  /** Writes to the guests not invited yet. Missing when nobody is left or the viewer can't. */
  onInvite?: () => void;
  inviting: number;
  /** Guests not invited yet an email can reach, whoever added them. */
  emailable: number;
  last: boolean;
}) {
  const theme = useTheme();
  const [listing, setListing] = useState(false);
  const { sends, notInvited } = item;
  const only = sends.length === 1 && item.otherWays === 0 ? sends[0] : null;
  const onlySent = only && invitationSending(only, data.guests);
  const unreachable = Math.max(notInvited.length - emailable, 0);
  const errors = [...new Set(sends.map((s) => s.error).filter(Boolean))].join(" ");
  const others = data.guests.filter((g) => item.otherGuests.includes(g.id)).map((g) => g.name);
  const inner = [styles.inner, { borderTopColor: theme.border }];
  return (
    <Row
      last={last}
      date={formatDay(item.at)}
      icon="checkCircle"
      tone="done"
      title="Invitation"
      lines={
        only && onlySent
          ? [only.content.subject ? subjectOf(only) : null, recipientsLine(onlySent.names, only.sentCount, NAMES_SHOWN), onlySent.outcome]
          : [invitedLine(item)]
      }
      error={errors || null}
      onOpen={only ? () => onOpen(only) : undefined}
      button={onInvite ? { title: `Invite ${inviting}`, label: `Invite ${plural(inviting, "guest", "guests")}`, onPress: onInvite } : undefined}
    >
      {only
        ? null
        : sends.map((send) => {
            const { names, outcome } = invitationSending(send, data.guests);
            return (
              <Pressable
                key={send.id}
                accessibilityRole="button"
                accessibilityHint="Opens the email"
                onPress={() => {
                  haptic();
                  onOpen(send);
                }}
                style={({ pressed }) => [...inner, { opacity: pressed ? 0.6 : 1 }]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="subhead" style={{ fontWeight: "600" }}>
                    Emailed {plural(send.sentCount, "guest", "guests")} on {formatDay(send.sentAt ?? send.createdAt)}
                  </Text>
                  {[send.content.subject, names.length > 0 && recipientsLine(names, send.sentCount, NAMES_SHOWN), outcome].map((line) =>
                    line ? (
                      <Text key={line} variant="footnote" tone="secondary">
                        {line}
                      </Text>
                    ) : null,
                  )}
                </View>
                <Icon name="chevronRight" size={14} color={theme.textTertiary} />
              </Pressable>
            );
          })}
      {item.otherWays > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: listing }}
          onPress={() => {
            haptic();
            setListing(!listing);
          }}
          style={({ pressed }) => [...inner, { opacity: pressed ? 0.6 : 1 }]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="subhead" style={{ fontWeight: "600" }}>
              {`${plural(item.otherWays, "guest", "guests")} invited${sends.length > 0 ? " another way" : ""}`}
            </Text>
            <Text variant="footnote" tone="secondary">
              By text, in person or by mail, or by an older email
            </Text>
            <Text variant="footnote" tone="secondary">
              {listing ? others.join(", ") : recipientsLine(others, item.otherWays, NAMES_SHOWN)}
            </Text>
          </View>
          <Icon name={listing ? "chevronUp" : "chevronDown"} size={14} color={theme.textTertiary} />
        </Pressable>
      ) : null}
      {notInvited.length > 0 ? (
        <View style={inner}>
          <Text variant="footnote" style={{ flex: 1, fontWeight: "600" }}>
            {notInvited.length === 1 ? "1 guest isn't invited yet" : `${notInvited.length} guests aren't invited yet`}
            {/* The button only counts guests an email can reach, and that the viewer can invite. */}
            {unreachable > 0 ? (
              <Text variant="footnote" tone="tertiary" style={{ fontWeight: "400" }}>
                {" "}
                · {unreachable} can&apos;t be emailed
              </Text>
            ) : null}
          </Text>
        </View>
      ) : null}
    </Row>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  today: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.lg },
  todayLine: { flex: 1, height: StyleSheet.hairlineWidth, opacity: 0.5 },
  row: { flexDirection: "row", gap: spacing.md },
  rail: { width: 20, alignItems: "center", gap: spacing.xs, paddingTop: spacing.md, paddingBottom: spacing.xs },
  line: { flex: 1, width: 1 },
  card: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg },
  top: { flexDirection: "row", gap: spacing.sm, padding: spacing.md },
  words: { flex: 1, gap: spacing.xs },
  title: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: 2 },
  button: { alignSelf: "flex-start", marginTop: spacing.xs },
  inner: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
});
