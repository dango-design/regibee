// The composer: the email a host sends to the guests they picked, with a
// preview of it as the first guest gets it. The website's EventSendComposer
// (src/components/event-send-composer.tsx), in its words, running the same
// server actions (src/lib/actions/event-sends.ts).
//
// The guest list opens it with the guests chosen there, and the Messages tab
// opens it for a draft. Params: `eventId`, `kind`, `guests` (guest ids, comma
// separated) and, for a draft, `draftId`. Send and Schedule ask first, with
// who gets it (askToSend). Send now then closes the screen and shows a toast
// with Undo while the send waits (startUndoableSend). Later saves it for the
// website's hourly job.

import { router, Stack, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useState } from "react";
import { Alert, Platform, Pressable, View } from "react-native";

import { canAddGuests, canChangeGuest, pageRole } from "@shared/event-host-roles";
import type { EventPageData, SendSetup } from "@shared/events-page-types";
import { familyEmails } from "@shared/event-updates";
import { namesList } from "@shared/households";
import { composerConfirm } from "@shared/send-confirm";
import {
  cleanSendContent,
  defaultSendContent,
  defaultSendSubject,
  giftChoice,
  isSendKind,
  openSendContent,
  replyHostIds,
  replyNames,
  GIFT_CHOICES,
  MAX_SEND_FROM_LENGTH,
  MAX_SEND_MESSAGE_LENGTH,
  MAX_SEND_SUBJECT_LENGTH,
  SEND_KINDS,
  sameSendContent,
  sendAudience,
  sendFromName,
  sendKindLabel,
  sendStart,
  sendTimeProblem,
  sendWordFields,
  setGiftChoice,
  setReplyHost,
  setSendLine,
  showsSendLine,
  skippedLines,
  switchSendKind,
  type SendContent,
  type SendHero,
  type SendKind,
  type SendLine,
  type SendWordField,
} from "@shared/event-sends";

import { ChoiceSheet } from "@/components/choice-sheet";
import { DateField } from "@/components/date-field";
import { EmailPreview } from "@/components/event/email-preview";
import { SendGuestPicker } from "@/components/event/send-guest-picker";
import { Icon } from "@/components/icon";
import { KeyboardScrollView } from "@/components/keyboard";
import { SegmentedControl } from "@/components/segmented-control";
import { showToast } from "@/components/toast";
import { Button, EmptyState, ErrorState, Field, FieldLabel, haptic, IconButton, LoadingState, SwitchRow, Text } from "@/components/ui";
import { ValueRow } from "@/components/value-row";
import { errorMessage } from "@/lib/data";
import { askToSend, formatSendTime, startUndoableSend } from "@/lib/event-sends-data";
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

export default function EventSendScreen() {
  const params = useLocalSearchParams<{ eventId: string; kind?: string; guests?: string; draftId?: string }>();
  const theme = useTheme();
  const page = useEventPage(params.eventId);
  const data = page.data;
  const draft = params.draftId ? (data?.sends ?? []).find((s) => s.id === params.draftId && s.status === "draft" && s.can_change !== false) : undefined;

  let body;
  if (!data) {
    body = page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  } else if (!data.sendSetup) {
    // Only opened when the website sends this, so this means an older website.
    body = <EmptyState icon="error" title="Not available yet" message="Send invitations from the guest list instead." />;
  } else if (!canAddGuests(pageRole(data))) {
    body = <EmptyState icon="lock" title="You can't send emails" message="Ask the event's owner if you need to." />;
  } else if (params.draftId && !draft) {
    body = <EmptyState icon="error" title="This draft is gone" message="It may have been sent or deleted on another device." />;
  } else {
    const kind: SendKind = draft?.kind ?? (isSendKind(params.kind) ? params.kind : "invitation");
    const guestIds = draft?.guestIds ?? (params.guests ? params.guests.split(",").filter(Boolean) : []);
    body = (
      <Composer
        // The guests they can email: a co-host who can only add guests emails the ones they added.
        data={{ ...data, guests: data.guests.filter((g) => canChangeGuest(pageRole(data), g)) }}
        setup={data.sendSetup}
        startKind={kind}
        startGuestIds={guestIds}
        startContent={draft?.content ?? null}
        draftId={draft?.id ?? null}
      />
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: "Email guests",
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

function Composer({
  data,
  setup,
  startKind,
  startGuestIds,
  startContent,
  draftId: startDraftId,
}: {
  data: EventPageData;
  setup: SendSetup;
  startKind: SendKind;
  startGuestIds: string[];
  startContent: SendContent | null;
  draftId: string | null;
}) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const { context } = setup;
  const eventId = data.event.id;
  const sends = data.sends ?? [];

  const [kind, setKind] = useState<SendKind>(startKind);
  // Each kind's email as it is now, and as it opened. Picking another kind
  // keeps this one's changes, and closing saves every kind that changed.
  const [written, setWritten] = useState<Partial<Record<SendKind, Written>>>(() => {
    const saved = sendStart(startKind, sends, context);
    const opened = startContent ? openSendContent(startContent, startKind, context) : saved.content;
    return { [startKind]: { content: opened, opened, draftId: startDraftId ?? (startContent ? null : saved.draftId) } };
  });
  const { content, draftId } = written[kind]!;
  const setContent = (change: (c: SendContent) => SendContent) =>
    setWritten((all) => ({ ...all, [kind]: { ...all[kind]!, content: change(all[kind]!.content) } }));
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(startGuestIds));
  const [showWords, setShowWords] = useState(false);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [date, setDate] = useState<string | null>(tomorrow);
  const [hour, setHour] = useState("9");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [choosing, setChoosing] = useState<"hour" | null>(null);
  const [busy, setBusy] = useState<"send" | "draft" | "test" | null>(null);
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState(data.replyToEmail ?? "");
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof SendContent>(key: K, value: SendContent[K]) => setContent((c) => ({ ...c, [key]: value }));

  const setWord = (id: SendWordField["id"], value: string) =>
    setContent((c) => (id === "button" ? { ...c, button: value } : { ...c, words: { ...c.words, [id]: value } }));

  const setLine = (line: SendLine, on: boolean) => setContent((c) => setSendLine(c, line, on));

  // The guests as the list has them now. One removed since is left out.
  const included = data.guests.filter((g) => chosen.has(g.id));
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
        : audience.send.filter((g) => g.reminded_at).length;
  const skipped = skippedLines(audience.skipped);
  const saveTheDate = kind === "save_the_date";
  // With only a gift note, there's no list to link to or mention.
  const hasLists = setup.gifts.titles.length > 0;
  // Who a guest's reply reaches. The host's own account without a choice.
  const replyHosts = setup.replyHosts ?? [];
  const you = replyHosts.find((h) => h.isYou)?.id ?? "";
  const hostIds = replyHosts.map((h) => h.id);
  const replyIds = replyHostIds(content, you, hostIds);
  const replyTo =
    replyIds.length === 0
      ? "Replies won't reach any host."
      : !content.replyTo
        ? data.replyToEmail && `Replies go to ${data.replyToEmail}.`
        : `Replies go to ${namesList(replyHosts.filter((h) => replyIds.includes(h.id)).map((h) => (h.isYou ? "you" : h.name)))}.`;
  // The preview is the email as the first guest it goes to gets it.
  const sample = audience.send[0] ?? included[0] ?? null;
  const subject = content.subject.trim() || defaultSendSubject(kind, setup.details.title);
  const fromName = sendFromName(content, setup.hostName);
  const wordFields = sendWordFields(kind, content, {
    hostName: setup.hostName,
    event: setup.details,
    gifts: setup.gifts,
    context,
    replyNames: replyNames(content, you, replyHosts),
  });

  const hostedField = wordFields.find((field) => field.id === "hosted");

  function pickKind(next: SendKind) {
    if (!written[next]) {
      // One the host wrote before opens as they left it. A new one keeps this one's look, with its own words.
      const saved = sendStart(next, sends, context);
      const fresh = saved.own ? saved.content : cleanSendContent(switchSendKind(content, saved.content), next, context);
      setWritten({ ...written, [next]: { content: fresh, opened: fresh, draftId: saved.draftId } });
    }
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
        // A draft the host opened keeps its guests. Otherwise it's the email alone, for whoever they pick next.
        guestIds: startDraftId && k === startKind ? included.map((g) => g.id) : [],
      });
    }
  }

  // Closing the screen any way, a swipe down included, saves what the host
  // changed first. If that fails, it asks before leaving without it.
  const [leaving, setLeaving] = useState(false);
  const letGo = usePreventRemove(changed.length > 0 && !leaving, async ({ repeat }) => {
    if (busy) return;
    const leave = () => {
      setLeaving(true);
      repeat();
    };
    setBusy("draft");
    try {
      await keepChanges(changed);
      showToast("Your changes are saved for next time");
      leave();
    } catch (e) {
      setBusy(null);
      Alert.alert("Leave without saving?", `${errorMessage(e)} Your changes will be lost.`, [
        { text: "Keep editing", style: "cancel" },
        { text: "Leave", style: "destructive", onPress: leave },
      ]);
    }
  });

  /** Closes once the email is sent or saved. Changes to another kind stay for next time. */
  async function closeAfterSaving() {
    await keepChanges(changed.filter((k) => k !== kind)).catch(() => undefined);
    setLeaving(true);
    letGo();
    router.back();
  }

  const usual = defaultSendContent(kind, context);

  function startOver() {
    const before = content;
    haptic();
    setContent(() => usual);
    showToast({ message: "Back to the usual email", icon: "undo", action: { label: "Undo", onPress: () => setContent(() => before) } });
  }

  const sendAt = when === "later" ? laterTime(date, hour) : null;

  async function send() {
    const timeProblem = sendAt !== null ? sendTimeProblem(sendAt) : null;
    if (timeProblem) {
      haptic("warning");
      setError(timeProblem);
      return;
    }
    // The last look: who gets it, the subject and when.
    const yes = await askToSend(
      composerConfirm({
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
        { kind, content, guestIds: included.map((g) => g.id), sendAt, draftId },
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
      await run("eventSends.saveSendDraft", eventId, { draftId, kind, content, guestIds: included.map((g) => g.id) });
      haptic("success");
      await closeAfterSaving();
      showToast("Saved as a draft, in Messages");
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  }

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
    when === "later" ? "Schedule" : `Send ${sendKindLabel(kind).toLowerCase()}${count > 0 ? ` to ${plural(count, "1 guest", "# guests")}` : ""}`;
  const heroOptions: { value: SendHero; label: string }[] = [
    { value: "design", label: "Your design" },
    ...(context.hasPicture ? [{ value: "picture" as const, label: "Your picture" }] : []),
    { value: "none", label: "None" },
  ];

  return (
    <>
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.lg, paddingBottom: 80 })}
      >
        <Text variant="footnote" tone="secondary">
          {count === 0 ? "No one gets this yet" : `${plural(count, "1 guest gets", "# guests get")} this`}
          {emails !== count ? ` (${plural(emails, "1 email", "# emails")})` : ""}.
          {replyTo ? ` ${replyTo}` : ""}
        </Text>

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
            <View style={{ gap: spacing.sm }}>
              <FieldLabel>What to send</FieldLabel>
              <SegmentedControl
                accessibilityLabel="What to send"
                options={SEND_KINDS.map((k) => ({ value: k.id, label: k.label, main: k.id === "invitation" }))}
                value={kind}
                onChange={pickKind}
              />
              {kind === "reminder" && setup.autoReminderOn ? (
                <Text variant="footnote" tone="tertiary">
                  Regibee sends one like this on {setup.autoReminderOn} to guests who haven&apos;t replied.
                </Text>
              ) : null}
            </View>

            {data.guests.length > 0 ? (
              <SendGuestPicker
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
                notes={skipped}
              />
            ) : null}

            <View style={{ gap: spacing.sm }}>
              <FieldLabel>Top of the email</FieldLabel>
              <SegmentedControl
                accessibilityLabel="Top of the email"
                options={heroOptions}
                value={content.hero}
                onChange={(hero) => set("hero", hero)}
              />
            </View>

            <Field
              label="From"
              value={content.from}
              onChangeText={(value) => set("from", value)}
              placeholder={setup.hostName}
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
                    onValueChange={(on) => setContent((c) => setReplyHost(c, host.id, on, you, hostIds))}
                  />
                ))}
                <Text variant="footnote" tone="tertiary">
                  {replyIds.length === 0 ? "Replies won't reach any host." : "A guest who replies sees the email address."}
                </Text>
              </View>
            ) : null}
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
              maxLength={MAX_SEND_MESSAGE_LENGTH}
            />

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
                          <FieldLabel style={{ flex: 1 }}>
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
            <EmailPreview eventId={eventId} kind={kind} content={content} guestId={sample?.id ?? null} />
          </View>
        )}

        {error ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <View style={{ gap: spacing.sm }}>
          <Button
            title={sendLabel}
            icon={when === "later" ? "clock" : "send"}
            size="medium"
            loading={busy === "send"}
            disabled={busy !== null || count === 0}
            onPress={send}
          />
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
          <Button
            title="Save draft"
            size="medium"
            variant="secondary"
            loading={busy === "draft"}
            disabled={busy !== null}
            onPress={saveDraft}
          />
          {sameSendContent(content, usual) ? null : (
            <Button title="Start over" size="medium" variant="ghost" disabled={busy !== null} onPress={startOver} />
          )}
        </View>
      </KeyboardScrollView>

      <ChoiceSheet
        visible={choosing === "hour"}
        onClose={() => setChoosing(null)}
        title="Time"
        choices={HOURS.map((h) => ({ key: h.value, label: h.label, selected: hour === h.value, onPress: () => setHour(h.value) }))}
      />
    </>
  );
}
