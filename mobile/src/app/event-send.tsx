// The composer: the email a host sends to guests, with a preview of it as the
// first guest gets it. The website's EventSendComposer
// (src/components/event-send-composer.tsx), in its words, running the same
// server actions (src/lib/actions/event-sends.ts).
//
// The guest list opens it with the guests chosen there. The Messages tab
// opens it for a new email, a draft or a scheduled send, with what it's for
// already picked, and to change the reminder Regibee sends by itself. The
// params are ComposerOptions in src/lib/event-sends-data.ts, set by
// openComposer. Send and Schedule ask first, with who gets it (askToSend).
// Send now then closes the screen and shows a toast with Undo while the send
// waits (startUndoableSend). Later saves it for the website's hourly job.

import { router, Stack, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Platform, Pressable, View } from "react-native";

import { canAddGuests, canChangeGuest, canEditEvent, canManageGuests, pageRole } from "@shared/event-host-roles";
import type { EventPageData, SendSetup } from "@shared/events-page-types";
import { addDays, dateIn, familyEmails, rsvpReminderDays } from "@shared/event-updates";
import { formatShortEventDate } from "@shared/events";
import { sortTags } from "@shared/guest-tags";
import { namesList } from "@shared/households";
import { automaticGuests, reminderDayChoices, skippedIds } from "@shared/message-timeline";
import { composerConfirm, messageConfirm } from "@shared/send-confirm";
import {
  cleanSendContent,
  defaultGroup,
  defaultSendContent,
  defaultSendSubject,
  giftChoice,
  isSendKind,
  maxSendMessage,
  mayWriteSend,
  messagePosting,
  newMessageContent,
  openSendContent,
  replyHostIds,
  replyNames,
  GIFT_CHOICES,
  MAX_SEND_FROM_LENGTH,
  MAX_SEND_SUBJECT_LENGTH,
  POSTING_WORDS,
  SEND_KIND_OPTIONS,
  sameSendContent,
  sendAudience,
  sendFromName,
  sendGroupLabel,
  sendGroupOptions,
  sendKindLabel,
  sendStart,
  sendTimeProblem,
  sendWordFields,
  setGiftChoice,
  setReplyHost,
  setSendLine,
  showsSendLine,
  signupNudge,
  skippedLines,
  switchSendKind,
  usualReminder,
  type SendContent,
  type SendGroup,
  type SendHero,
  type SendKind,
  type SendLine,
  type SendTo,
  type SendWordField,
} from "@shared/event-sends";

import { ChoiceSheet } from "@/components/choice-sheet";
import { DateField } from "@/components/date-field";
import { AutomaticGuests, sameSkip } from "@/components/event/automatic-guests";
import { EmailPreview } from "@/components/event/email-preview";
import { SendGuestPicker } from "@/components/event/send-guest-picker";
import { Icon } from "@/components/icon";
import { KeyboardScrollView } from "@/components/keyboard";
import { SegmentedControl } from "@/components/segmented-control";
import { showToast } from "@/components/toast";
import { Button, EmptyState, ErrorState, Field, FieldLabel, haptic, IconButton, LoadingState, SwitchRow, Text } from "@/components/ui";
import { ValueRow } from "@/components/value-row";
import { errorMessage } from "@/lib/data";
import {
  allSends,
  askToSend,
  canComposeMessages,
  canLeaveOutGuests,
  formatSendTime,
  groupFromParams,
  groupLabel,
  groupNow,
  startUndoableSend,
  timelineSignup,
} from "@/lib/event-sends-data";
import { useEventPage, useRunEventAction } from "@/lib/events-data";
import { toYmd } from "@/lib/format";
import { pageContent } from "@/lib/layout";
import { radius, spacing, useTheme } from "@/lib/theme";

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("#", String(n)));

/** 6 AM to 11 PM, as on the website. */
const HOURS = Array.from({ length: 18 }, (_, i) => i + 6).map((h) => ({
  value: String(h),
  label: `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`,
}));

function tomorrow(): string {
  return toYmd(new Date(Date.now() + 24 * 60 * 60 * 1000));
}

/** The day and hour the host picked, in their own time zone, as an ISO time. */
function laterTime(date: string | null, hour: string): string {
  if (!date) return "";
  const [y, m, d] = date.split("-").map(Number);
  const at = new Date(y, (m || 1) - 1, d || 1, Number(hour), 0, 0, 0);
  return Number.isFinite(at.getTime()) ? at.toISOString() : "";
}

/** A send's time as the "Later" fields hold it, in the host's own time zone. */
function dayAndHour(iso: string): { date: string; hour: string } {
  const at = new Date(iso);
  return { date: toYmd(at), hour: String(Math.min(Math.max(at.getHours(), 6), 23)) };
}

/** What the composer opens with. */
interface ComposerStart {
  kind: SendKind;
  /** The guests ticked when it opens. Empty to write the email first. */
  guestIds: string[];
  /** The group it goes to, instead of guests picked by name. */
  to: SendTo | null;
  /** A draft's content, or the content to start from. */
  content: SendContent | null;
  /** The draft or scheduled send being opened, which the send replaces. */
  draftId: string | null;
  /** When the scheduled send being changed goes. */
  sendAt: string | null;
  /** The day to suggest, as YYYY-MM-DD. Without it, the email goes now. */
  sendOn: string | null;
  /** The reminder Regibee sends before the reply-by date, instead of a send of the host's. */
  automatic: { rsvpBy: string; today: string; days: number; content: unknown; on: boolean; skip: string[] } | null;
}

export default function EventSendScreen() {
  const params = useLocalSearchParams<{
    eventId: string;
    kind?: string;
    guests?: string;
    draftId?: string;
    group?: string;
    tag?: string;
    sendOn?: string;
    signup?: string;
    automatic?: string;
  }>();
  const theme = useTheme();
  const page = useEventPage(params.eventId);
  const data = page.data;
  // A scheduled send opens here too, to change it. A draft stays found while
  // it's being sent, since it turns into a scheduled send.
  const draft =
    data && params.draftId
      ? allSends(data).find(
          (s) => s.id === params.draftId && (s.status === "draft" || s.status === "scheduled") && s.can_change !== false,
        )
      : undefined;

  let body;
  if (!data) {
    body = page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  } else if (!data.sendSetup) {
    // Only opened when the website sends this, so this means an older website.
    body = <EmptyState icon="error" title="Not available yet" message="Send invitations from the guest list instead." />;
  } else if (!canAddGuests(pageRole(data)) || (params.automatic && !canEditEvent(pageRole(data)))) {
    body = <EmptyState icon="lock" title="You can't send emails" message="Ask the event's owner if you need to." />;
  } else if (params.draftId && !draft) {
    body = <EmptyState icon="error" title="This email is gone" message="It may have been sent or deleted on another device." />;
  } else if (params.automatic && !data.event.rsvp_by) {
    body = <EmptyState icon="bellOff" title="No reminder to change" message="Regibee sends it before the RSVP deadline, and this event has none." />;
  } else {
    const { event } = data;
    body = (
      <Composer
        // The guests they can email: a co-host who can only add guests emails the ones they added.
        data={{ ...data, guests: data.guests.filter((g) => canChangeGuest(pageRole(data), g)) }}
        setup={data.sendSetup}
        start={{
          kind: draft?.kind ?? (isSendKind(params.kind) ? params.kind : "invitation"),
          guestIds: draft?.guestIds ?? (params.guests ? params.guests.split(",").filter(Boolean) : []),
          to: draft ? (draft.to ?? null) : groupFromParams(params),
          content: draft?.content ?? (params.signup ? signupNudge(newMessageContent(allSends(data), data.sendSetup.context), event.title) : null),
          draftId: draft?.id ?? null,
          sendAt: draft?.status === "scheduled" ? draft.sendAt : null,
          sendOn: params.sendOn ?? null,
          automatic:
            params.automatic && event.rsvp_by
              ? {
                  rsvpBy: event.rsvp_by,
                  today: dateIn(event.time_zone),
                  days: rsvpReminderDays(event),
                  content: event.rsvp_reminder_content ?? null,
                  on: event.auto_rsvp_reminder !== false,
                  skip: skippedIds("reply_reminder", event),
                }
              : null,
        }}
      />
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: params.automatic ? "Reminder to reply" : "Email guests",
          headerLeft:
            Platform.OS === "ios"
              ? () => <IconButton icon="close" accessibilityLabel="Close" onPress={() => router.back()} />
              : undefined,
          headerStyle: { backgroundColor: theme.background },
        }}
      />
      {body}
    </>
  );
}

/** One kind of email in the composer. */
interface Written {
  content: SendContent;
  /** The content it opened with. */
  opened: SendContent;
  /** The draft it came from, which sending or saving replaces. */
  draftId: string | null;
}

/** What "Send to" holds for guests picked by name. */
const PICKED = "picked";

function Composer({ data, setup, start: opened }: { data: EventPageData; setup: SendSetup; start: ComposerStart }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const { context } = setup;
  const eventId = data.event.id;
  const sends = allSends(data);
  const tags = data.tags ?? [];
  // An older server has no messages and no groups, only guests picked by name.
  const composes = canComposeMessages(data);
  // A co-host who can only add guests picks them by name too, and writes no messages.
  const role = pageRole(data);
  const managesAll = canManageGuests(role);
  // As it was when the composer opened. Sending or saving loads the event again.
  const [start] = useState(opened);
  const { automatic } = start;

  const [kind, setKind] = useState<SendKind>(start.kind);
  // Each kind's email as it is now, and as it opened. Picking another kind
  // keeps this one's changes, and saving on the way out saves every kind that changed.
  const [written, setWritten] = useState<Partial<Record<SendKind, Written>>>(() => {
    if (automatic) {
      const reminder = automatic.content ? openSendContent(automatic.content, "reminder", context) : usualReminder(sends, context);
      return { reminder: { content: reminder, opened: reminder, draftId: null } };
    }
    const saved = sendStart(start.kind, sends, context);
    const first = start.content ? openSendContent(start.content, start.kind, context) : saved.content;
    return { [start.kind]: { content: first, opened: first, draftId: start.draftId ?? (start.content ? null : saved.draftId) } };
  });
  const { content, draftId } = written[kind]!;
  const setContent = (change: (c: SendContent) => SendContent) =>
    setWritten((all) => ({ ...all, [kind]: { ...all[kind]!, content: change(all[kind]!.content) } }));
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(start.guestIds));
  // A message or a reminder can go to a group, worked out when it goes.
  const [groups, setGroups] = useState<Partial<Record<SendKind, SendTo | null>>>({ [start.kind]: start.to });
  const to = groups[kind] ?? null;
  const setTo = (next: SendTo | null) => setGroups((all) => ({ ...all, [kind]: next }));
  // How many days before the reply-by date Regibee's reminder goes.
  const [days, setDays] = useState(automatic?.days ?? 0);
  // Whether it goes at all, and the guests the host left out.
  const [on, setOn] = useState(automatic?.on ?? true);
  const [firstSkip] = useState<ReadonlySet<string>>(() => new Set(automatic?.skip));
  const [skip, setSkip] = useState(firstSkip);
  // Choosing what else goes in a plain message.
  const [showLook, setShowLook] = useState(false);
  const [showWords, setShowWords] = useState(false);
  const [planned] = useState(() => (start.sendAt ? dayAndHour(start.sendAt) : null));
  const [when, setWhen] = useState<"now" | "later">(planned || start.sendOn ? "later" : "now");
  const [date, setDate] = useState<string | null>(
    () => planned?.date ?? (start.sendOn && start.sendOn > tomorrow() ? start.sendOn : tomorrow()),
  );
  const [hour, setHour] = useState(planned?.hour ?? "9");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [choosing, setChoosing] = useState<"kind" | "to" | "tag" | "days" | "hour" | null>(null);
  const [busy, setBusy] = useState<"send" | "draft" | "test" | null>(null);
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState(data.replyToEmail ?? "");
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof SendContent>(key: K, value: SendContent[K]) => setContent((c) => ({ ...c, [key]: value }));

  const setWord = (id: SendWordField["id"], value: string) =>
    setContent((c) => (id === "button" ? { ...c, button: value } : { ...c, words: { ...c.words, [id]: value } }));

  const setLine = (line: SendLine, on: boolean) => setContent((c) => setSendLine(c, line, on));

  // The guests as the list has them now. One removed since is left out.
  // Regibee's own reminder has its own list.
  const reminderList = automatic && automaticGuests("reply_reminder", data.guests, skip, addDays(automatic.rsvpBy, -days), { rsvp_by: automatic.rsvpBy });
  const getsReminder = new Set(reminderList?.emailed.filter((g) => !g.off).map((g) => g.id));
  const included = automatic
    ? data.guests.filter((g) => getsReminder.has(g.id))
    : to
      ? groupNow(to, data)
      : data.guests.filter((g) => chosen.has(g.id));
  const audience = sendAudience(kind, included, undefined, data.guests);
  const count = audience.send.length;
  // One email per address: someone with none, like a kid, hears through
  // their family (familyEmails). An address the host isn't shown still counts.
  const countable = (list: typeof data.guests) => list.map((g) => (g.email_hidden && !g.email ? { ...g, email: "private" } : g));
  const emails = familyEmails(countable(audience.send), countable(data.guests)).length;
  const already =
    kind === "invitation"
      ? audience.send.filter((g) => g.invited_at).length
      : kind === "save_the_date"
        ? audience.send.filter((g) => g.save_the_date_at).length
        : kind === "reminder"
          ? audience.send.filter((g) => g.reminded_at).length
          : 0;
  const skipped = skippedLines(audience.skipped);
  const saveTheDate = kind === "save_the_date";
  const ownMessage = kind === "message";
  // Where a message shows besides the email. With nobody to email, it can
  // still be posted for guests the host texted the link.
  const posting = ownMessage ? messagePosting(to) : "nowhere";
  const posts = Boolean(to) && (posting === "everyone" || (posting === "guests" && included.length > 0));
  // With only a gift note, there's no list to link to or mention.
  const hasLists = setup.gifts.titles.length > 0;
  // Who a guest's reply reaches. The host's own account without a choice.
  const replyHosts = setup.replyHosts ?? [];
  const you = replyHosts.find((h) => h.isYou)?.id ?? "";
  // Whose replies they are without a choice: Regibee's own reminder is the owner's, who is first.
  const sender = (automatic && replyHosts[0]?.id) || you;
  const hostIds = replyHosts.map((h) => h.id);
  const replyIds = replyHostIds(content, sender, hostIds);
  const replyTo =
    replyIds.length === 0
      ? "Replies won't reach any host."
      : !content.replyTo && sender === you
        ? data.replyToEmail && `Replies go to ${data.replyToEmail}.`
        : `Replies go to ${namesList(replyHosts.filter((h) => replyIds.includes(h.id)).map((h) => (h.isYou ? "you" : h.name)))}.`;
  // The preview is the email as the first guest it goes to gets it.
  const sample = audience.send[0] ?? included[0] ?? null;
  const subject = content.subject.trim() || defaultSendSubject(kind, setup.details.title);
  // Regibee's reminder goes in the event's or the owner's name, not the viewer's.
  const hostName = (automatic && setup.automaticHostName) || setup.hostName;
  const fromName = sendFromName(content, hostName);
  const wordFields = sendWordFields(kind, content, {
    hostName,
    event: setup.details,
    gifts: setup.gifts,
    context,
    replyNames: replyNames(content, sender, replyHosts),
  });

  const hostedField = wordFields.find((field) => field.id === "hosted");

  function pickKind(next: SendKind) {
    if (!written[next]) {
      // One the host wrote before opens as they left it. A new one keeps this one's look, with its own words.
      const saved = sendStart(next, sends, context);
      // A message looks nothing like an invitation, so going to or from one keeps only who it's from.
      const fresh = saved.own
        ? saved.content
        : next === "message" || ownMessage
          ? { ...saved.content, from: content.from, replyTo: content.replyTo }
          : cleanSendContent(switchSendKind(content, saved.content), next, context);
      setWritten({ ...written, [next]: { content: fresh, opened: fresh, draftId: saved.draftId } });
    }
    if (composes && managesAll && !(next in groups)) setGroups({ ...groups, [next]: chosen.size > 0 ? null : defaultGroup(next, data.guests) });
    setKind(next);
  }

  const changed = (Object.keys(written) as SendKind[]).filter((k) => !sameSendContent(written[k]!.content, written[k]!.opened));

  /** Keeps the emails that changed, for the next time the composer opens. */
  async function keepChanges(kinds: SendKind[]) {
    for (const k of kinds) {
      await run("eventSends.saveSendDraft", eventId, {
        draftId: written[k]!.draftId,
        kind: k,
        content: written[k]!.content,
        // A draft the host opened keeps its guests, and so does a message,
        // which is a draft of its own. Otherwise it's the email alone, for
        // whoever they pick next.
        ...((start.draftId && k === start.kind) || k === "message"
          ? { guestIds: groups[k] ? [] : [...chosen], to: groups[k] ?? null }
          : { guestIds: [] }),
      });
    }
  }

  // Closing the screen any way, a swipe down included, asks first once
  // something changed. A new email or a draft can be kept as a draft. Regibee's
  // reminder and a scheduled send go by themselves, so saving changes those.
  const goesByItself = Boolean(automatic || start.sendAt);
  const [leaving, setLeaving] = useState(false);
  // For a scheduled send, when it goes and who gets it would be lost too.
  const moved = planned !== null && (when === "now" || date !== planned.date || hour !== planned.hour || JSON.stringify(to) !== JSON.stringify(start.to));
  const sameGuests = kind !== start.kind || (JSON.stringify(to) === JSON.stringify(start.to) && (to !== null || sameSkip(chosen, new Set(start.guestIds))));
  const reminderChanged = automatic !== null && (days !== automatic.days || on !== automatic.on || !sameSkip(skip, firstSkip));
  // A message with no words yet isn't worth a draft, whoever it's for.
  const blank = ownMessage && !content.message.trim() && !content.subject.trim();
  const unsaved = changed.length > 0 || moved || reminderChanged || (!automatic && !sameGuests && !blank);
  // Set below, once the saves it picks from are there.
  const saveOnTheWayOut = useRef<() => void>(() => undefined);
  const letGo = usePreventRemove(unsaved && !leaving, ({ repeat }) => {
    if (busy) return;
    const leave = () => {
      setLeaving(true);
      repeat();
    };
    Alert.alert(
      goesByItself ? "Save your changes?" : "Save this as a draft?",
      goesByItself ? "Without saving, it goes out as it was before." : "You can finish it later from Messages. Nothing is sent.",
      [
        { text: "Keep editing", style: "cancel" },
        { text: "Don't save", style: "destructive", onPress: leave },
        { text: goesByItself ? "Save changes" : "Save draft", onPress: () => saveOnTheWayOut.current() },
      ],
    );
  });

  /** Only a kind that isn't on screen changed. */
  async function saveOtherKinds() {
    setBusy("draft");
    setError(null);
    try {
      await keepChanges(changed);
      haptic("success");
      showToast("Saved as a draft, in Messages");
      setLeaving(true);
      letGo();
      router.back();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  }

  /** Closes once the email is sent or saved. Changes to another kind stay for next time. */
  async function closeAfterSaving() {
    await keepChanges(changed.filter((k) => k !== kind)).catch(() => undefined);
    setLeaving(true);
    letGo();
    router.back();
  }

  const usual = automatic ? usualReminder(sends, context) : defaultSendContent(kind, context);

  function startOver() {
    const before = content;
    haptic();
    setContent(() => usual);
    showToast({ message: "Back to the usual email", icon: "undo", action: { label: "Undo", onPress: () => setContent(() => before) } });
  }

  const sendAt = when === "later" ? laterTime(date, hour) : null;
  const sendsTo = { guestIds: to ? [] : included.map((g) => g.id), to };

  async function send() {
    const timeProblem = sendAt !== null ? sendTimeProblem(sendAt) : null;
    if (timeProblem) {
      haptic("warning");
      setError(timeProblem);
      return;
    }
    if (ownMessage && !content.message.trim()) {
      haptic("warning");
      setError("Write your message.");
      setView("edit");
      return;
    }
    setError(null);
    // The last look: who gets it, the subject and when.
    const yes = await askToSend(
      count === 0 && posts && !sendAt
        ? messageConfirm({ names: [], emails: 0, subject, everyone: posting === "everyone" })
        : composerConfirm({
            group: to && groupLabel(to, data),
            kind: sendKindLabel(kind),
            names: audience.send.map((g) => g.name),
            subject,
            when: sendAt ? formatSendTime(sendAt) : null,
          }),
    );
    if (!yes) return;
    setBusy("send");
    setError(null);
    try {
      const result = await run<{ sendId: string; sendAt: string; guests: number; emails: number }>(
        "eventSends.sendEventEmail",
        eventId,
        { kind, content, ...sendsTo, sendAt, draftId },
      );
      await closeAfterSaving();
      if (sendAt) {
        haptic("success");
        showToast(`Scheduled for ${formatSendTime(sendAt)}`);
      } else {
        startUndoableSend({ eventId, sendId: result.sendId, kind, guests: result.guests ?? count });
      }
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  }

  async function saveDraft() {
    setBusy("draft");
    setError(null);
    try {
      await run("eventSends.saveSendDraft", eventId, { draftId, kind, content, ...sendsTo });
      haptic("success");
      await closeAfterSaving();
      showToast("Saved as a draft, in Messages");
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  }

  async function saveReminder() {
    setBusy("send");
    setError(null);
    try {
      const same = sameSendContent(content, usual);
      await run("eventSends.saveReplyReminder", eventId, {
        days,
        content: same ? null : content,
        ...(on !== automatic?.on && { on }),
        ...(!sameSkip(skip, firstSkip) && { skip: [...skip] }),
      });
      haptic("success");
      showToast(on || on === automatic?.on ? "Reminder saved" : "Reminder turned off");
      setLeaving(true);
      letGo();
      router.back();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  }

  useEffect(() => {
    saveOnTheWayOut.current = () => {
      if (automatic) void saveReminder();
      // It still emails guests, so it asks who and when, like any change to it.
      else if (start.sendAt) void send();
      else if (changed.includes(kind) || !sameGuests) void saveDraft();
      else void saveOtherKinds();
    };
  });

  async function sendTest() {
    setBusy("test");
    setError(null);
    try {
      const { to } = await run<{ to: string }>("eventSends.sendTestEmail", eventId, {
        kind,
        content,
        to: testTo.trim(),
      });
      haptic("success");
      showToast(`Sent a test to ${to}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const sendLabel =
    when === "later"
      ? "Schedule"
      : count === 0 && posts
        ? "Post on the invitation"
        : `Send ${sendKindLabel(kind).toLowerCase()}${count > 0 ? ` to ${plural(count, "1 guest", "# guests")}` : ""}`;
  const groupChoices = sendGroupOptions(kind, timelineSignup(data) !== null, to?.group)
    .map((group) => ({ group, size: groupNow({ group, tagId: to?.tagId ?? null }, data).length }))
    // The waitlist only matters on an event with one.
    .filter(({ group, size }) => group !== "waitlist" || size > 0 || to?.group === group);
  const pickGroup = (value: string) => setTo(value === PICKED ? null : { group: value as SendGroup, tagId: to?.tagId ?? null });
  const dayLabel = (n: number) => `${plural(n, "The day", "# days")} before the RSVP deadline`;
  const dayChoices = automatic ? reminderDayChoices({ ...automatic }) : [];
  const reminderDay = dayChoices.find((choice) => choice.days === days);
  const kindOptions = SEND_KIND_OPTIONS.filter(
    (option) => mayWriteSend(role, { kind: option.value }) && (composes || option.value !== "message"),
  );
  const heroOptions: { value: SendHero; label: string }[] = [
    { value: "design", label: "Your design" },
    ...(context.hasPicture ? [{ value: "picture" as const, label: "Your picture" }] : []),
    { value: "none", label: "None" },
  ];

  // Beside the button that was tapped: Save is in the header, Send at the end.
  const errorLine = error ? (
    <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
      {error}
    </Text>
  ) : null;

  return (
    <>
      {/* At the top, as on the app's other edit screens: the form is long. */}
      {automatic ? (
        <Stack.Screen
          options={{
            headerRight: () => (
              <Button title="Save" size="small" loading={busy === "send"} disabled={busy !== null || !unsaved} onPress={saveReminder} />
            ),
          }}
        />
      ) : null}
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.lg, paddingBottom: 80 })}
      >
        <Text variant="footnote" tone="secondary">
          {[
            !automatic &&
              `${count === 0 ? "No one gets this yet" : `${plural(count, "1 guest gets", "# guests get")} this`}${
                emails !== count ? ` (${plural(emails, "1 email", "# emails")})` : ""
              }.`,
            replyTo,
          ]
            .filter(Boolean)
            .join(" ")}
        </Text>

        {automatic ? errorLine : null}

        <SegmentedControl
          accessibilityLabel="Show"
          role="tab"
          options={[
            { value: "edit", label: "Edit" },
            { value: "preview", label: "Preview" },
          ]}
          value={view}
          onChange={setView}
        />

        {view === "edit" ? (
          <>
            {/* Picked before it opened, so it's one quiet row. */}
            {automatic || start.sendAt ? null : (
              <View style={{ gap: spacing.sm }}>
                <ValueRow
                  label="What to send"
                  value={kindOptions.find((option) => option.value === kind)?.label ?? ""}
                  onPress={() => setChoosing("kind")}
                />
                {kind === "reminder" && setup.autoReminderOn ? (
                  <Text variant="footnote" tone="tertiary">
                    Regibee sends one like this on {setup.autoReminderOn} to guests who haven&apos;t replied.
                  </Text>
                ) : null}
              </View>
            )}

            {automatic ? <SwitchRow label="Send this reminder" value={on} onValueChange={setOn} /> : null}
            {automatic ? (
              <View style={{ gap: spacing.sm }}>
                <ValueRow label="When" value={reminderDay ? formatShortEventDate(reminderDay.date) : ""} onPress={() => setChoosing("days")} />
                <Text variant="footnote" tone="tertiary">
                  {dayLabel(days)}.
                </Text>
              </View>
            ) : null}
            {reminderList ? (
              <AutomaticGuests
                group="Guests who haven't replied"
                guests={reminderList}
                skip={skip}
                onChange={canLeaveOutGuests(data) ? setSkip : undefined}
              />
            ) : null}

            {composes && managesAll && !automatic && (ownMessage || kind === "reminder") && data.guests.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <ValueRow
                  label="Send to"
                  value={to ? `${sendGroupLabel(to.group)} · ${groupNow(to, data).length}` : "Guests I pick"}
                  onPress={() => setChoosing("to")}
                />
                {to && ownMessage && tags.length > 0 ? (
                  <ValueRow
                    label="Tag"
                    value={to.tagId ? (tags.find((t) => t.id === to.tagId)?.name ?? "A deleted tag") : "Any tag"}
                    onPress={() => setChoosing("tag")}
                  />
                ) : null}
                {to
                  ? [...(posting === "nowhere" ? [] : [POSTING_WORDS[posting]]), ...skipped].map((line) => (
                      <Text key={line} variant="footnote" tone="tertiary">
                        {line}
                      </Text>
                    ))
                  : null}
              </View>
            ) : null}

            {data.guests.length > 0 && !to && !automatic ? (
              <SendGuestPicker
                // Its filter starts again for another kind.
                key={kind}
                kind={kind}
                guests={data.guests}
                sends={sends}
                messages={data.messages}
                tags={data.tags ?? []}
                chosen={chosen}
                onChange={setChosen}
                title={
                  <Text variant="callout" style={{ fontWeight: "600" }}>
                    To {plural(count, "1 guest", "# guests")}
                    {already > 0 ? (
                      <Text variant="callout" tone="tertiary">
                        {" "}
                        · {plural(already, "1 already got one", "# already got one")}
                      </Text>
                    ) : null}
                  </Text>
                }
                notes={posting === "guests" && count > 0 ? [POSTING_WORDS.guests, ...skipped] : skipped}
              />
            ) : null}

            {automatic ? null : (
              <View style={{ gap: spacing.sm }}>
                <FieldLabel>When</FieldLabel>
                <SegmentedControl
                  accessibilityLabel="When"
                  options={[
                    { value: "now", label: "Now" },
                    { value: "later", label: "Later" },
                  ]}
                  value={when}
                  onChange={(next) => {
                    setWhen(next);
                    setError(null);
                  }}
                />
                {when === "later" ? (
                  <>
                    <DateField label="Day" value={date} onChange={setDate} clearable={false} />
                    <ValueRow
                      label="Time"
                      value={HOURS.find((h) => h.value === hour)?.label ?? ""}
                      onPress={() => setChoosing("hour")}
                    />
                    <Text variant="footnote" tone="tertiary">
                      It goes out within the hour after.
                    </Text>
                  </>
                ) : null}
              </View>
            )}

            <Field
              label="Subject"
              value={content.subject}
              onChangeText={(value) => set("subject", value)}
              placeholder={defaultSendSubject(kind, setup.details.title)}
              maxLength={MAX_SEND_SUBJECT_LENGTH}
            />
            <Field
              label="Message"
              value={content.message}
              onChangeText={(value) => set("message", value)}
              multiline
              maxLength={maxSendMessage(kind)}
              placeholder={ownMessage ? "Parking is behind the building. See you Saturday!" : undefined}
            />

            {/* A message is mostly its words, so the rest waits behind a button. */}
            {ownMessage ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showLook }}
                onPress={() => {
                  haptic();
                  setShowLook(!showLook);
                }}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44, opacity: pressed ? 0.6 : 1 })}
              >
                <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
                  Change the look and sender
                </Text>
                <Icon name={showLook ? "chevronUp" : "chevronDown"} size={14} color={theme.tint} weight="semibold" />
              </Pressable>
            ) : null}
            {!ownMessage || showLook ? (
              <>
                <View style={{ gap: spacing.sm }}>
                  <FieldLabel>Top of the email</FieldLabel>
                  <SegmentedControl
                    accessibilityLabel="Top of the email"
                    options={heroOptions}
                    value={content.hero}
                    onChange={(hero) => set("hero", hero)}
                  />
                </View>

                <View style={{ gap: spacing.xs }}>
                  <FieldLabel>Show in the email</FieldLabel>
                  <SwitchRow label="Their first name" value={content.greeting} onValueChange={(on) => set("greeting", on)} />
                  {hostedField && (hostedField.line || !hostedField.shown) ? (
                    <SwitchRow
                      label={`"${content.words.hosted || hostedField.placeholder || "Hosted by"}"`}
                      value={hostedField.shown}
                      onValueChange={(on) => setLine("hosted", on)}
                    />
                  ) : null}
                  <SwitchRow label="Date, time and place" value={content.details} onValueChange={(on) => set("details", on)} />
                  {context.hasReplyBy && !saveTheDate ? (
                    <SwitchRow
                      label={`"Please reply by ${setup.details.rsvpBy ?? ""}"`}
                      value={content.replyBy}
                      onValueChange={(on) => set("replyBy", on)}
                    />
                  ) : null}
                  {context.hasGifts && !hasLists && !saveTheDate ? (
                    <SwitchRow label="Note about gifts" value={content.gifts} onValueChange={(on) => set("gifts", on)} />
                  ) : null}
                  {setup.details.signup && !saveTheDate ? (
                    <SwitchRow label="Sign-ups" value={showsSendLine(content, "signup")} onValueChange={(on) => setLine("signup", on)} />
                  ) : null}
                  {setup.details.exchange && !saveTheDate ? (
                    <SwitchRow
                      label="Gift exchange"
                      value={showsSendLine(content, "exchange")}
                      onValueChange={(on) => setLine("exchange", on)}
                    />
                  ) : null}
                  <SwitchRow
                    label="Last line, about the link and replies"
                    value={showsSendLine(content, "footer")}
                    onValueChange={(on) => setLine("footer", on)}
                  />
                </View>

                {context.hasGifts && hasLists && !saveTheDate ? (
                  <View style={{ gap: spacing.sm }}>
                    <FieldLabel>Gift lists</FieldLabel>
                    <SegmentedControl
                      accessibilityLabel="Gift lists"
                      options={GIFT_CHOICES}
                      value={giftChoice(content)}
                      onChange={(choice) => setContent((c) => setGiftChoice(c, choice))}
                    />
                  </View>
                ) : null}

                <View style={{ borderWidth: 1, borderColor: theme.border, borderRadius: radius.md, backgroundColor: theme.surface, padding: spacing.md, gap: spacing.md }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showWords }}
                    onPress={() => {
                      haptic();
                      setShowWords(!showWords);
                    }}
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 32, opacity: pressed ? 0.6 : 1 })}
                  >
                    <Text variant="callout" style={{ flex: 1, fontWeight: "600" }}>
                      Change other words
                    </Text>
                    <Icon name={showWords ? "chevronUp" : "chevronDown"} size={14} color={theme.textTertiary} weight="semibold" />
                  </Pressable>
                  {showWords
                    ? wordFields.map((field) => {
                        const { line } = field;
                        return (
                          <View key={field.id} style={{ gap: 6 }}>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                              <FieldLabel readWithField={field.shown} style={{ flex: 1 }}>
                                {field.label}
                                {field.shown ? null : (
                                  <Text variant="footnote" tone="tertiary">
                                    {" "}
                                    · Not in the email
                                  </Text>
                                )}
                              </FieldLabel>
                              {line ? (
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={`${field.shown ? "Leave out" : "Add"}: ${field.label}`}
                                  hitSlop={12}
                                  onPress={() => {
                                    haptic();
                                    setLine(line, !field.shown);
                                  }}
                                  style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                                >
                                  <Text variant="footnote" style={{ color: theme.tint, fontWeight: "600" }}>
                                    {field.shown ? "Leave out" : "Add"}
                                  </Text>
                                </Pressable>
                              ) : null}
                            </View>
                            {field.shown ? (
                              <Field
                                accessibilityLabel={field.label}
                                value={field.id === "button" ? content.button : content.words[field.id]}
                                onChangeText={(value) => setWord(field.id, value)}
                                placeholder={field.placeholder}
                                hint={field.hint}
                                maxLength={field.maxLength}
                                multiline={field.id === "closing" || field.id === "footer"}
                              />
                            ) : null}
                          </View>
                        );
                      })
                    : null}
                </View>

                <Field
                  label="From"
                  value={content.from}
                  onChangeText={(value) => set("from", value)}
                  placeholder={hostName}
                  hint={`Guests see "${fromName} via Regibee".`}
                  maxLength={MAX_SEND_FROM_LENGTH}
                />
                {replyHosts.length > 0 ? (
                  <View style={{ gap: spacing.xs }}>
                    <FieldLabel>Guests can reply to</FieldLabel>
                    {replyHosts.map((host) => (
                      <SwitchRow
                        key={host.id}
                        label={host.isYou ? "You" : host.name}
                        value={replyIds.includes(host.id)}
                        onValueChange={(on) => setContent((c) => setReplyHost(c, host.id, on, sender, hostIds))}
                      />
                    ))}
                    <Text variant="footnote" tone="tertiary">
                      {replyIds.length === 0 ? "Replies won't reach any host." : "A guest who replies sees the email address."}
                    </Text>
                  </View>
                ) : null}
              </>
            ) : null}
          </>
        ) : (
          <View style={{ gap: spacing.sm }}>
            <View style={{ borderRadius: radius.md, backgroundColor: theme.surfaceAlt, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: 2 }}>
              <Text variant="footnote" tone="tertiary" numberOfLines={1}>
                From{" "}
                <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
                  {fromName} via Regibee
                </Text>
                {sample ? (
                  <>
                    {" "}
                    to{" "}
                    <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
                      {sample.name}
                    </Text>
                  </>
                ) : null}
              </Text>
              <Text variant="subhead" style={{ fontWeight: "600" }} numberOfLines={2}>
                {subject}
              </Text>
            </View>
            <EmailPreview eventId={eventId} kind={kind} content={content} guestId={sample?.id ?? null} automatic={automatic !== null} />
          </View>
        )}

        {automatic ? null : errorLine}
        <View style={{ gap: spacing.sm }}>
          {automatic ? null : (
            <Button
              title={sendLabel}
              icon={when === "later" ? "clock" : "send"}
              size="medium"
              loading={busy === "send"}
              // A group can fill up before a scheduled one goes.
              disabled={busy !== null || (count === 0 && !posts && !(to && when === "later"))}
              onPress={send}
            />
          )}
          {testing ? (
            <>
              <Field
                label="Send a test to"
                value={testTo}
                onChangeText={setTestTo}
                placeholder={data.replyToEmail ?? "name@example.com"}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Button
                title="Send test"
                size="medium"
                variant="secondary"
                loading={busy === "test"}
                disabled={busy !== null}
                onPress={sendTest}
              />
            </>
          ) : (
            <Button title="Send a test" size="medium" variant="secondary" disabled={busy !== null} onPress={() => setTesting(true)} />
          )}
          {/* A scheduled send goes back to being a draft from its "…" menu. */}
          {goesByItself ? null : (
            <Button
              title="Save draft"
              size="medium"
              variant="secondary"
              loading={busy === "draft"}
              disabled={busy !== null}
              onPress={saveDraft}
            />
          )}
          {sameSendContent(content, usual) ? null : (
            <Button title="Start over" size="medium" variant="ghost" disabled={busy !== null} onPress={startOver} />
          )}
        </View>
      </KeyboardScrollView>

      <ChoiceSheet
        visible={choosing === "kind"}
        onClose={() => setChoosing(null)}
        title="What to send"
        choices={kindOptions.map((option) => ({
          key: option.value,
          label: option.label,
          selected: option.value === kind,
          onPress: () => pickKind(option.value),
        }))}
      />
      <ChoiceSheet
        visible={choosing === "to"}
        onClose={() => setChoosing(null)}
        title="Send to"
        choices={[
          ...groupChoices.map(({ group, size }) => ({
            key: group as string,
            label: sendGroupLabel(group),
            detail: plural(size, "1 guest", "# guests"),
            selected: to?.group === group,
            onPress: () => pickGroup(group),
          })),
          { key: PICKED, label: "Guests I pick", selected: !to, separate: true, onPress: () => pickGroup(PICKED) },
        ]}
      />
      <ChoiceSheet
        visible={choosing === "tag"}
        onClose={() => setChoosing(null)}
        title="Tag"
        choices={[{ id: null, name: "Any tag" }, ...sortTags(tags)].map((t) => ({
          key: t.id ?? "any",
          label: t.name,
          selected: (to?.tagId ?? null) === t.id,
          onPress: () => to && setTo({ ...to, tagId: t.id }),
        }))}
      />
      <ChoiceSheet
        visible={choosing === "days"}
        onClose={() => setChoosing(null)}
        title="When"
        choices={dayChoices.map((choice) => ({
          key: String(choice.days),
          label: formatShortEventDate(choice.date),
          detail: dayLabel(choice.days),
          selected: choice.days === days,
          onPress: () => setDays(choice.days),
        }))}
      />
      <ChoiceSheet
        visible={choosing === "hour"}
        onClose={() => setChoosing(null)}
        title="Time"
        choices={HOURS.map((h) => ({ key: h.value, label: h.label, selected: hour === h.value, onPress: () => setHour(h.value) }))}
      />
    </>
  );
}
