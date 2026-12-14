// The composer: the email a host sends to the guests they picked, with a
// preview of it as the first guest gets it. The website's EventSendComposer
// (src/components/event-send-composer.tsx), in its words, running the same
// server actions (src/lib/actions/event-sends.ts).
//
// The guest list opens it with the guests chosen there, and the Messages tab
// opens it for a draft. Params: `eventId`, `kind`, `guests` (guest ids, comma
// separated) and, for a draft, `draftId`. Send now closes the screen and
// shows a toast with Undo while the send waits (startUndoableSend). Later
// saves it for the website's hourly job.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";

import { canEditEvent, pageRole } from "@shared/event-host-roles";
import type { EventPageData, SendSetup } from "@shared/events-page-types";
import { familyEmails } from "@shared/event-updates";
import {
  cleanSendContent,
  defaultSendContent,
  defaultSendSubject,
  isSendKind,
  MAX_SEND_FROM_LENGTH,
  MAX_SEND_MESSAGE_LENGTH,
  MAX_SEND_SUBJECT_LENGTH,
  SEND_KINDS,
  sendAudience,
  sendFromName,
  sendKindLabel,
  sendTimeProblem,
  sendWordFields,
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
import { SelectBox } from "@/components/event/guest-tags";
import { Icon } from "@/components/icon";
import { KeyboardScrollView } from "@/components/keyboard";
import { SegmentedControl } from "@/components/segmented-control";
import { showToast } from "@/components/toast";
import { Button, EmptyState, ErrorState, Field, FieldLabel, haptic, IconButton, LoadingState, SwitchRow, Text } from "@/components/ui";
import { ValueRow } from "@/components/value-row";
import { errorMessage } from "@/lib/data";
import { formatSendTime, latestSendContent, startUndoableSend } from "@/lib/event-sends-data";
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
  const draft = params.draftId ? (data?.sends ?? []).find((s) => s.id === params.draftId && s.status === "draft") : undefined;

  let body;
  if (!data) {
    body = page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  } else if (!data.sendSetup) {
    // Only opened when the website sends this, so this means an older website.
    body = <EmptyState icon="error" title="Not available yet" message="Send invitations from the guest list instead." />;
  } else if (!canEditEvent(pageRole(data))) {
    body = <EmptyState icon="lock" title="You can't send emails" message="Ask the event's owner if you need to." />;
  } else if (params.draftId && !draft) {
    body = <EmptyState icon="error" title="This draft is gone" message="It may have been sent or deleted on another device." />;
  } else {
    const kind: SendKind = draft?.kind ?? (isSendKind(params.kind) ? params.kind : "invitation");
    const guestIds = draft?.guestIds ?? (params.guests ? params.guests.split(",").filter(Boolean) : []);
    body = (
      <Composer
        data={data}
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

function Composer({
  data,
  setup,
  startKind,
  startGuestIds,
  startContent,
  draftId,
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
  const [latest] = useState(() => latestSendContent(data.sends ?? []));
  const contentFor = (kind: SendKind, content?: SendContent | null) =>
    cleanSendContent(content ?? latest[kind] ?? defaultSendContent(kind, context), kind, context);

  const [kind, setKind] = useState<SendKind>(startKind);
  const [content, setContent] = useState<SendContent>(() => contentFor(startKind, startContent));
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(startGuestIds));
  const [showGuests, setShowGuests] = useState(startGuestIds.length === 0);
  const [showWords, setShowWords] = useState(false);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [date, setDate] = useState<string | null>(tomorrow);
  const [hour, setHour] = useState("9");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [choosing, setChoosing] = useState<"hour" | null>(null);
  const [busy, setBusy] = useState<"send" | "draft" | "test" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState(data.replyToEmail ?? "");

  const set = <K extends keyof SendContent>(key: K, value: SendContent[K]) => setContent((c) => ({ ...c, [key]: value }));

  const setWord = (id: SendWordField["id"], value: string) =>
    setContent((c) => (id === "button" ? { ...c, button: value } : { ...c, words: { ...c.words, [id]: value } }));

  const setLine = (line: SendLine, on: boolean) => setContent((c) => setSendLine(c, line, on));

  // The guests as the list has them now. One removed since is left out.
  // Opened with nobody picked, it offers every guest.
  const picked = startGuestIds.length > 0 ? data.guests.filter((g) => startGuestIds.includes(g.id)) : data.guests;
  const included = picked.filter((g) => chosen.has(g.id));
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
        : 0;
  const skipped = skippedLines(audience.skipped);
  const saveTheDate = kind === "save_the_date";
  // The preview is the email as the first guest it goes to gets it.
  const sample = audience.send[0] ?? included[0] ?? null;
  const subject = content.subject.trim() || defaultSendSubject(kind, setup.details.title);
  const fromName = sendFromName(content, setup.hostName);
  const wordFields = sendWordFields(kind, content, {
    hostName: setup.hostName,
    event: setup.details,
    gifts: setup.gifts,
    context,
  });

  function pickKind(next: SendKind) {
    setKind(next);
    // The look carries over; the words start again for the new kind.
    const fresh = contentFor(next);
    setContent((current) => cleanSendContent(switchSendKind(current, fresh), next, context));
  }

  const sendAt = when === "later" ? laterTime(date, hour) : null;

  async function send() {
    const timeProblem = sendAt !== null ? sendTimeProblem(sendAt) : null;
    if (timeProblem) {
      haptic("warning");
      setError(timeProblem);
      return;
    }
    setBusy("send");
    setError(null);
    try {
      const result = await run<{ sendId: string; sendAt: string; guests: number; emails: number }>(
        "eventSends.sendEventEmail",
        eventId,
        { kind, content, guestIds: included.map((g) => g.id), sendAt, draftId },
      );
      router.back();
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
      router.back();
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
      const { to } = await run<{ to: string }>("eventSends.sendTestEmail", eventId, { kind, content, to: testTo.trim() });
      haptic("success");
      setTesting(false);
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
          {data.replyToEmail ? ` Replies go to ${data.replyToEmail}.` : ""}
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
                options={SEND_KINDS.map((k) => ({ value: k.id, label: k.label }))}
                value={kind}
                onChange={pickKind}
              />
            </View>

            {picked.length > 0 ? (
              <View style={{ borderWidth: 1, borderColor: theme.border, borderRadius: radius.md, backgroundColor: theme.surface, padding: spacing.md, gap: spacing.sm }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showGuests }}
                  onPress={() => {
                    haptic();
                    setShowGuests(!showGuests);
                  }}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 32, opacity: pressed ? 0.6 : 1 })}
                >
                  <Text variant="callout" style={{ flex: 1, fontWeight: "600" }}>
                    To {plural(count, "1 guest", "# guests")}
                    {already > 0 ? (
                      <Text variant="callout" tone="tertiary">
                        {" "}
                        · {plural(already, "1 already got one", "# already got one")}
                      </Text>
                    ) : null}
                  </Text>
                  <Icon name={showGuests ? "chevronUp" : "chevronDown"} size={14} color={theme.textTertiary} weight="semibold" />
                </Pressable>
                {showGuests
                  ? picked.map((g) => {
                      const on = chosen.has(g.id);
                      return (
                        <Pressable
                          key={g.id}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on }}
                          accessibilityLabel={g.name}
                          onPress={() => {
                            haptic();
                            setChosen((current) => {
                              const next = new Set(current);
                              if (on) next.delete(g.id);
                              else next.add(g.id);
                              return next;
                            });
                          }}
                          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 40, opacity: pressed ? 0.6 : 1 })}
                        >
                          <View style={{ marginTop: -8 }}>
                            <SelectBox selected={on} />
                          </View>
                          <Text variant="callout" style={{ flex: 1 }} numberOfLines={1}>
                            {g.name}
                          </Text>
                        </Pressable>
                      );
                    })
                  : null}
                {skipped.map((line) => (
                  <Text key={line} variant="footnote" tone="tertiary">
                    {line}
                  </Text>
                ))}
              </View>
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
              <SwitchRow label="Date, time and place" value={content.details} onValueChange={(on) => set("details", on)} />
              {context.hasReplyBy && !saveTheDate ? (
                <SwitchRow
                  label={`"Please reply by ${setup.details.rsvpBy ?? ""}"`}
                  value={content.replyBy}
                  onValueChange={(on) => set("replyBy", on)}
                />
              ) : null}
              {context.hasGifts && !saveTheDate ? (
                <SwitchRow label="Gift lists" value={content.gifts} onValueChange={(on) => set("gifts", on)} />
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
            </View>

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
                            multiline={field.id === "closing"}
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
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                maxLength={254}
              />
              <Button
                title="Send test"
                size="medium"
                variant="secondary"
                loading={busy === "test"}
                disabled={busy !== null || !testTo.trim()}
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
