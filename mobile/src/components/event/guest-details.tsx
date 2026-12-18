// A guest's details, to read: the website's GuestDetailsDialog
// (src/components/guest-details-dialog.tsx), in its words. Nothing here
// changes the guest by accident. Changing details or an RSVP waits behind
// Edit (src/app/event-guest-edit.tsx) and Edit family (event-family-edit.tsx).
//
// - A guest in a family shows the whole family. What belongs to all of them
//   (an answer asked once per RSVP, the sign-up, the message) shows once at
//   the top, and each person's RSVP, own answers and gifts on their row. The
//   guest who was tapped is marked, and any person opens in place for their
//   contact details, actions, gifts and timeline.
// - A guest on their own shows all of that straight away.
//
// What goes where, and the words, are in src/lib/guest-details.ts. The server
// has already left out gifts this host may not see (src/lib/guest-gifts.ts),
// so this only shows what arrives.

import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Linking, Platform, Pressable, Share, StyleSheet, View } from "react-native";

import { bounceNote } from "@shared/email-bounces";
import { canManageGuests, pageRole } from "@shared/event-host-roles";
import { readInviteMethod } from "@shared/event-sends";
import { RSVP_LABELS, type EventGuest, type RsvpStatus } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import {
  answerCounts,
  contactParts,
  detailTimeline,
  familyDetails,
  familyRepliedAt,
  replyLine,
  type DetailFact,
  type DetailStep,
  type StepIcon,
} from "@shared/guest-details";
import { canEmail } from "@shared/guest-emails";
import { guestGiftDetail, guestGiftTitle, hiddenGiftsText, type GuestGiftsInfo } from "@shared/guest-gifts";
import { MESSAGE_SOURCE_LABELS, type GuestMessage } from "@shared/guest-messages";
import { EMAIL_OPEN_HINT, seenState } from "@shared/guest-opens";
import { emailsToGuest } from "@shared/guest-sent-emails";
import { tagsOf } from "@shared/guest-tags";
import { firstName, householdName } from "@shared/households";
import { replacedReply } from "@shared/rsvp-changes";
import { cleanPhone, smsLink, textInviteMessage } from "@shared/text-invites";

import { GuestFollow } from "@/components/event/guest-follow";
import { GuestHistory } from "@/components/event/guest-history";
import { STATUS_TONE } from "@/components/event/guest-row";
import { guestLink, shortDay } from "@/components/event/guest-screen";
import { TagChip } from "@/components/event/guest-tags";
import { HeaderMenu } from "@/components/header-menu";
import { Icon, type IconName } from "@/components/icon";
import { showToast } from "@/components/toast";
import { Button, haptic, IconButton, Pill, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { allSends, openComposer } from "@/lib/event-sends-data";
import { useRunEventAction } from "@/lib/events-data";
import { initials } from "@/lib/format";
import { radius, spacing, useTheme, type Theme } from "@/lib/theme";

function longDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** The reader's calendar day, to tell whether two replies came the same day. */
function dayKey(iso: string): string {
  return new Date(iso).toDateString();
}

function editGuest(data: EventPageData, guestId: string) {
  router.push({ pathname: "/event-guest-edit", params: { eventId: data.event.id, guestId } });
}

// ── Parts ────────────────────────────────────────────────────

function Avatar({ guest, large = false, current = false }: { guest: EventGuest; large?: boolean; current?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        large ? styles.largeAvatar : styles.avatar,
        guest.unnamed
          ? { borderWidth: 1, borderStyle: "dashed", borderColor: theme.border }
          : { backgroundColor: current ? theme.tint : theme.tintSoft },
      ]}
    >
      <Text
        variant={large ? "callout" : "caption"}
        style={{ fontWeight: "700", color: guest.unnamed ? theme.textTertiary : current ? theme.onTint : theme.tint }}
      >
        {guest.unnamed ? "?" : initials(guest.name)}
      </Text>
    </View>
  );
}

/** An RSVP. On a row shaded surfaceAlt, the neutral pill's own grey wouldn't show. */
function RsvpPill({ status, shaded = false }: { status: RsvpStatus; shaded?: boolean }) {
  const tone = STATUS_TONE[status];
  return (
    // A Pill keeps to the top of its row; this lets the row place it.
    <View>
      <Pill tone={shaded && tone === "neutral" ? "surface" : tone} label={RSVP_LABELS[status]} />
    </View>
  );
}

function PartHeading({ children }: { children: string }) {
  return (
    <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** The guest's email, phone and profile. */
function Contact({ guest, everyone }: { guest: EventGuest; everyone: EventGuest[] }) {
  const parts = contactParts(guest, everyone);
  if (parts.length === 0 && !guest.follow) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      {parts.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.md, rowGap: 2 }}>
          {parts.map((part) => (
            <Text key={part} variant="subhead" tone="secondary" selectable>
              {part}
            </Text>
          ))}
        </View>
      ) : null}
      {guest.follow ? <GuestFollow guest={guest} follow={guest.follow} /> : null}
    </View>
  );
}

/** Copies a link, and says so for two seconds. */
function useCopy(text: string) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const copy = async () => {
    await Clipboard.setStringAsync(text);
    haptic("success");
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };
  return { copied, copy };
}

/** Sending a guest their invitation: through the composer, or straight away on an older website with none. */
function useInvite(data: EventPageData, guest: EventGuest) {
  const { run, isPending } = useRunEventAction();
  // A stopped address gets no email (@shared/email-bounces), and sends skip a
  // guest invited in person or by mail (@shared/event-sends).
  const canInvite = canEmail(guest) && !guest.email_stopped && !readInviteMethod(guest.invite_method);
  async function invite() {
    if (isPending) return;
    if (data.sendSetup) {
      openComposer(data.event.id, "invitation", [guest.id]);
      return;
    }
    try {
      await run("events.sendEventInvites", data.event.id, [guest.id]);
      haptic("success");
      showToast(`Sent the invitation to ${guest.name}`);
    } catch (e) {
      Alert.alert("That didn't work", errorMessage(e));
    }
  }
  return { canInvite, invite, inviting: isPending };
}

/** "…" beside the contact details, with what a host does less often: the share sheet, and sending again. */
function MoreMenu({ data, guest }: { data: EventPageData; guest: EventGuest }) {
  const { canInvite, invite } = useInvite(data, guest);
  return (
    <HeaderMenu
      size="small"
      accessibilityLabel={`More for ${guest.name}`}
      title={guest.name}
      choices={[
        { label: "Share link…", icon: "share", onPress: () => Share.share({ message: guestLink(data, guest) }) },
        ...(canInvite && guest.invited_at ? [{ label: "Send invitation again", icon: "send" as const, onPress: invite }] : []),
      ]}
    />
  );
}

/** What a host does with one guest: send their invitation, copy or text their link, and email them. */
function GuestActions({
  data,
  guest,
  inRow = false,
}: {
  data: EventPageData;
  guest: EventGuest;
  /** Inside a family's row, which has its own copy button, and Edit here. A guest on their own has Edit in the header. */
  inRow?: boolean;
}) {
  const { run } = useRunEventAction();
  const link = guestLink(data, guest);
  const { copied, copy } = useCopy(link);
  const { canInvite, invite, inviting } = useInvite(data, guest);
  const [marking, setMarking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // After "Text it" opened Messages for a guest not invited yet: ask whether it went.
  const [askTexted, setAskTexted] = useState(false);
  const eventId = data.event.id;
  // Regibee stopped emailing an address that bounced too often (@shared/email-bounces).
  const emailable = canEmail(guest) && !guest.email_stopped;

  async function markTexted() {
    setMarking(true);
    setError(null);
    try {
      await run("events.markTextInvited", eventId, guest.id);
      haptic("success");
      setAskTexted(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setMarking(false);
    }
  }

  /**
   * Opens the phone's messaging app with the guest's own link in a text
   * (src/lib/text-invites.ts). Regibee sends nothing itself, and can't tell
   * whether the text went, so a guest not invited yet counts as invited only
   * once the host says they sent it.
   */
  async function textIt() {
    setError(null);
    const phone = cleanPhone(guest.phone ?? "");
    const text = textInviteMessage({ eventTitle: data.event.title, hostName: data.event.hosted_by, url: link });
    try {
      await Linking.openURL(smsLink(phone && phone !== "invalid" ? phone : null, text, Platform.OS === "android" ? "android" : "ios"));
    } catch {
      setError("This phone can't send texts.");
      return;
    }
    if (!guest.invited_at) setAskTexted(true);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.actions}>
        {canInvite && !guest.invited_at && guest.rsvp_status === "pending" ? (
          <Button title="Send invitation" icon="send" size="small" loading={inviting} onPress={invite} />
        ) : null}
        {inRow ? null : (
          <Button title={copied ? "Copied" : "Copy link"} icon={copied ? "check" : "link"} size="small" variant="secondary" onPress={copy} />
        )}
        <Button title="Text it" icon="message" size="small" variant="secondary" onPress={textIt} />
        {/* All the hosts share a few messages a day, so they're for hosts who manage every guest. */}
        {emailable && canManageGuests(pageRole(data)) ? (
          <Button
            title="Message"
            icon="mail"
            size="small"
            variant="secondary"
            onPress={() => router.push({ pathname: "/event-guest-message", params: { eventId, guestId: guest.id } })}
          />
        ) : null}
        {inRow ? (
          <Button
            title={`Edit ${firstName(guest.name)}`}
            icon="edit"
            size="small"
            variant="secondary"
            onPress={() => editGuest(data, guest.id)}
          />
        ) : null}
      </View>
      {askTexted ? (
        <View style={styles.actions} accessibilityLiveRegion="polite">
          <Text variant="footnote" style={{ fontWeight: "600" }}>
            Did you send it?
          </Text>
          <Button title="Yes, mark as invited" size="small" loading={marking} onPress={markTexted} />
          <Button title="No" size="small" variant="ghost" onPress={() => setAskTexted(false)} />
        </View>
      ) : null}
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function BounceAlert({ guest, onFix }: { guest: EventGuest; onFix: () => void }) {
  const theme = useTheme();
  const note = bounceNote(guest);
  if (!note) return null;
  return (
    <View style={[styles.bounce, { backgroundColor: theme.dangerSoft }]}>
      <Icon name="error" size={16} color={theme.danger} />
      <View style={{ flex: 1, gap: spacing.sm, alignItems: "flex-start" }}>
        <Text variant="footnote" tone="danger">
          {note}
        </Text>
        <Button title="Fix email" size="small" variant="secondary" onPress={onFix} />
      </View>
    </View>
  );
}

function Facts({ facts }: { facts: DetailFact[] }) {
  return facts.map((fact) => (
    <View key={fact.label} style={styles.fact} accessible accessibilityLabel={`${fact.label}: ${fact.value}`}>
      <Text variant="subhead" tone="secondary" style={{ width: "36%" }}>
        {fact.label}
      </Text>
      <Text variant="subhead" style={{ flex: 1 }}>
        {fact.value}
      </Text>
    </View>
  ));
}

function MessageLine({ message, by }: { message: GuestMessage; by?: string | null }) {
  const where = MESSAGE_SOURCE_LABELS[message.from];
  return (
    <Text variant="subhead">
      “{message.text}”{" "}
      <Text variant="footnote" tone="secondary">
        {by ? `${firstName(by)} · ${where}` : where}
      </Text>
    </Text>
  );
}

/**
 * What the guest gave. The note about hidden gifts is the same for every
 * guest, so it gives nothing away. A website from before this sends no
 * `info`, and then nothing shows.
 */
function Gifts({ guest, info }: { guest: EventGuest; info: GuestGiftsInfo | null | undefined }) {
  const theme = useTheme();
  if (!info) return null;
  const gifts = guest.gifts ?? [];
  if (gifts.length === 0 && !info.hidden && !info.complete) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <PartHeading>Gifts</PartHeading>
      {gifts.map((gift) => (
        <View key={gift.id} style={styles.gift} accessible>
          <View style={[styles.giftIcon, { backgroundColor: theme.tintSoft }]}>
            <Icon name="gift" size={18} color={theme.tint} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="subhead" style={{ fontWeight: "600" }}>
              {guestGiftTitle(gift)}
            </Text>
            <Text variant="footnote" tone="secondary">
              {guestGiftDetail(gift, shortDay(gift.at))}
            </Text>
          </View>
        </View>
      ))}
      {info.hidden ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name="eyeSlash" size={16} color={theme.textTertiary} />
          <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
            {hiddenGiftsText(info)}
          </Text>
        </View>
      ) : gifts.length === 0 ? (
        <Text variant="footnote" tone="secondary">
          None in their name yet
        </Text>
      ) : null}
    </View>
  );
}

const STEP_ICONS: Record<StepIcon, IconName> = {
  reply: "reply",
  // A pencil for an answer a host set, which isn't the guest's own.
  host: "edit",
  bounce: "error",
  gift: "gift",
  email: "mail",
  reminder: "bell",
  sent: "send",
  delivered: "check",
  seen: "eye",
};

/** The colors of an answer's circle, the same as its pill's. */
function answerColors(status: RsvpStatus, theme: Theme): { bg: string; fg: string } {
  return {
    neutral: { bg: theme.surfaceAlt, fg: theme.textSecondary },
    tint: { bg: theme.tintSoft, fg: theme.tint },
    accent: { bg: theme.accentSoft, fg: theme.onAccentSoft },
    success: { bg: theme.successSoft, fg: theme.success },
  }[STATUS_TONE[status]];
}

/** Everything that happened with the guest, newest first, with their gifts. An email opens as they got it. */
function Timeline({ data, guest }: { data: EventPageData; guest: EventGuest }) {
  // The demo's emails can't be drawn, so it lists only when they went.
  const emails = data.sendSetup ? emailsToGuest(guest, data.guests, allSends(data), data.messages) : [];
  const steps = detailTimeline(guest, guest.gifts ?? [], RSVP_LABELS, emails);
  if (steps.length === 0) return null;
  const anyOpens = steps.some((step) => step.email);
  return (
    <View style={{ gap: spacing.xs }}>
      <PartHeading>Timeline</PartHeading>
      <View>
        {steps.map((step) => (
          <TimelineStep
            key={step.key}
            step={step}
            status={(step.status as RsvpStatus | undefined) ?? guest.rsvp_status}
            arrowRoom={anyOpens}
            onOpen={
              step.email &&
              (({ type, id }) => {
                haptic();
                router.push({
                  pathname: "/event-email",
                  params: { eventId: data.event.id, guestId: guest.id, ...(type === "send" ? { sendId: id } : { messageId: id }) },
                });
              })
            }
          />
        ))}
      </View>
      {seenState(guest) === "email_opened" ? (
        <Text variant="footnote" tone="tertiary">
          {EMAIL_OPEN_HINT}
        </Text>
      ) : null}
    </View>
  );
}

/** One step. An email says how it went under its name, and opens. */
function TimelineStep({
  step,
  status,
  arrowRoom,
  onOpen,
}: {
  step: DetailStep;
  status: RsvpStatus;
  /** Another step opens, so this one leaves room for its arrow and the dates line up. */
  arrowRoom: boolean;
  onOpen?: (email: NonNullable<DetailStep["email"]>) => void;
}) {
  const theme = useTheme();
  const bounced = step.kind === "bounce";
  const answered = step.kind === "reply" || step.kind === "host";
  const { email, result } = step;
  const colors = bounced
    ? { bg: theme.dangerSoft, fg: theme.danger }
    : answered
      ? answerColors(status, theme)
      : { bg: theme.tintSoft, fg: theme.tint };
  const how = result ? `${result.text}${result.at && shortDay(result.at) !== shortDay(step.at) ? ` ${shortDay(result.at)}` : ""}` : null;
  return (
    <Pressable
      style={({ pressed }) => [styles.step, pressed ? { opacity: 0.6 } : null]}
      disabled={!email || !onOpen}
      onPress={() => email && onOpen?.(email)}
      accessible
      accessibilityRole={email ? "button" : undefined}
      accessibilityLabel={`${step.label}, ${shortDay(step.at)}${how ? `, ${how}` : ""}${email ? ". See the email" : ""}`}
    >
      <View style={[styles.stepIcon, { backgroundColor: colors.bg }]}>
        <Icon name={STEP_ICONS[step.icon]} size={14} color={colors.fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="subhead" tone={bounced ? "danger" : undefined} style={{ fontWeight: bounced || answered ? "600" : "500" }}>
          {step.label}
        </Text>
        {how ? (
          <Text variant="footnote" tone={result?.error ? "danger" : "secondary"}>
            {how}
          </Text>
        ) : null}
      </View>
      <Text variant="footnote" tone="secondary">
        {shortDay(step.at)}
      </Text>
      {arrowRoom ? (
        <View style={styles.stepArrow}>{email ? <Icon name="chevronRight" size={12} color={theme.textTertiary} /> : null}</View>
      ) : null}
    </Pressable>
  );
}

// ── A guest on their own ─────────────────────────────────────

const ANSWER_ICONS: Record<RsvpStatus, IconName> = {
  yes: "check",
  maybe: "question",
  no: "close",
  pending: "clock",
  waitlist: "clock",
  requested: "clock",
  declined: "close",
};

/**
 * The guest's answer, whose it is and when, with their own reply under it
 * when a host's answer took its place. What they said with it comes last.
 */
function AnswerPanel({ data, guest }: { data: EventPageData; guest: EventGuest }) {
  const theme = useTheme();
  const own = familyDetails([guest], data.questions, data.signupsByGuest).own.get(guest.id);
  const reply = replyLine(guest, data.guests, { day: longDay, shortDay });
  const replaced = replacedReply(guest);
  const colors = answerColors(guest.rsvp_status, theme);
  const line = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border };
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.answer} accessible>
        <View style={[styles.answerIcon, { backgroundColor: colors.bg }]}>
          <Icon name={ANSWER_ICONS[guest.rsvp_status]} size={18} color={colors.fg} weight="bold" />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="headline">{RSVP_LABELS[guest.rsvp_status]}</Text>
          <Text variant="subhead" tone={reply.error ? "danger" : "secondary"}>
            {reply.text}
          </Text>
        </View>
      </View>
      {replaced ? (
        <View style={[styles.padded, styles.name, line]} accessible>
          <Icon name="reply" size={14} color={theme.textTertiary} />
          <Text variant="subhead">{guest.unnamed ? "They" : firstName(guest.name)} replied</Text>
          <RsvpPill status={replaced.status as RsvpStatus} />
          <Text variant="subhead" tone="secondary">
            {longDay(replaced.at)}
          </Text>
        </View>
      ) : null}
      {own && (own.facts.length > 0 || own.message) ? (
        <View style={[styles.padded, line]}>
          <Facts facts={own.facts} />
          {own.message ? <MessageLine message={own.message} /> : null}
        </View>
      ) : null}
    </View>
  );
}

export function GuestLook({ data, guest }: { data: EventPageData; guest: EventGuest }) {
  const tags = tagsOf(guest, data.tags ?? []);
  return (
    <>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <Avatar guest={guest} large current />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <View style={styles.name}>
            <Text variant="title" accessibilityRole="header" style={{ flexShrink: 1, fontStyle: guest.unnamed ? "italic" : "normal" }}>
              {guest.name}
            </Text>
            {guest.is_kid ? (
              <View>
                <Pill label="Child" />
              </View>
            ) : null}
            {tags.map((tag) => (
              <TagChip key={tag.id} name={tag.name} />
            ))}
          </View>
          <Contact guest={guest} everyone={data.guests} />
        </View>
        <MoreMenu data={data} guest={guest} />
      </View>
      <AnswerPanel data={data} guest={guest} />
      <BounceAlert guest={guest} onFix={() => editGuest(data, guest.id)} />
      <GuestActions data={data} guest={guest} />
      <Timeline data={data} guest={guest} />
      <Gifts guest={guest} info={data.guestGifts} />
      <GuestHistory entries={guest.other_events ?? []} />
    </>
  );
}

// ── A family ─────────────────────────────────────────────────

export function FamilyLook({ data, guest, family }: { data: EventPageData; guest: EventGuest; family: EventGuest[] }) {
  const theme = useTheme();
  const { shared, own } = familyDetails(family, data.questions, data.signupsByGuest);
  const repliedAt = familyRepliedAt(family, dayKey);
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text variant="title" accessibilityRole="header">
          {householdName(family)}
        </Text>
        <Text variant="subhead" tone="secondary">
          {answerCounts(family, RSVP_LABELS)}
        </Text>
        {repliedAt ? (
          <Text variant="subhead" style={{ fontWeight: "500" }}>
            Replied {longDay(repliedAt)}
          </Text>
        ) : null}
      </View>
      {shared.facts.length > 0 || shared.message ? (
        <View style={[styles.padded, { borderRadius: radius.lg, backgroundColor: theme.tintSoft }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="people" size={16} color={theme.tint} />
            <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }} accessibilityRole="header">
              For the whole family
            </Text>
          </View>
          <Facts facts={shared.facts} />
          {shared.message ? <MessageLine message={shared.message} by={shared.messageBy} /> : null}
        </View>
      ) : null}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {family.map((person, index) => (
          <FamilyPersonRow
            key={person.id}
            data={data}
            person={person}
            first={index === 0}
            facts={own.get(person.id)?.facts ?? []}
            message={own.get(person.id)?.message ?? null}
            showReply={!repliedAt}
            tapped={person.id === guest.id}
            open={openId === person.id}
            onToggle={() => setOpenId(openId === person.id ? null : person.id)}
          />
        ))}
      </View>
    </>
  );
}

function FamilyPersonRow({
  data,
  person,
  first,
  facts,
  message,
  showReply,
  tapped,
  open,
  onToggle,
}: {
  data: EventPageData;
  person: EventGuest;
  first: boolean;
  facts: DetailFact[];
  message: GuestMessage | null;
  /** The family didn't all reply on one day, so each row says when. */
  showReply: boolean;
  /** The guest whose row was tapped on the guest list. */
  tapped: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const theme = useTheme();
  const { copied, copy } = useCopy(guestLink(data, person));
  const reply = person.rsvp_status === "pending" || showReply ? replyLine(person, data.guests, { day: shortDay }) : null;
  const giftNames = (person.gifts ?? []).map(guestGiftTitle).join(", ");
  const shaded = tapped || open;
  const spoken = [
    person.name,
    person.is_kid ? "child" : "",
    RSVP_LABELS[person.rsvp_status],
    ...facts.map((fact) => `${fact.label}: ${fact.value}`),
    message?.text ?? "",
    reply?.text ?? "",
    giftNames ? `Gifts: ${giftNames}` : "",
  ];
  return (
    <View
      style={[
        { backgroundColor: shaded ? theme.surfaceAlt : theme.surface },
        first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
      ]}
    >
      {/* The copy button is beside the part that opens, not in it, so a screen reader reaches both. */}
      <View style={{ flexDirection: "row", alignItems: "flex-start", paddingRight: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={spoken.filter(Boolean).join(", ")}
          onPress={() => {
            haptic();
            onToggle();
          }}
          style={({ pressed }) => [styles.personRow, pressed ? { opacity: 0.6 } : null]}
        >
          <Avatar guest={person} current={tapped} />
          <View style={{ flex: 1, gap: 2, paddingTop: 5 }}>
            <View style={styles.name}>
              <Text
                variant="callout"
                tone={person.unnamed ? "tertiary" : undefined}
                style={{ flexShrink: 1, fontWeight: "600", fontStyle: person.unnamed ? "italic" : "normal" }}
              >
                {person.name}
              </Text>
              {person.is_kid ? (
                <View>
                  <Pill tone={shaded ? "surface" : "neutral"} label="Child" />
                </View>
              ) : null}
            </View>
            {facts.map((fact) => (
              <Text key={fact.label} variant="footnote">
                <Text variant="footnote" tone="secondary">
                  {fact.label}:
                </Text>{" "}
                {fact.value}
              </Text>
            ))}
            {message ? <Text variant="footnote">“{message.text}”</Text> : null}
            {reply ? (
              <Text variant="footnote" tone={reply.error ? "danger" : "secondary"} style={reply.error ? { fontWeight: "600" } : undefined}>
                {reply.text}
              </Text>
            ) : null}
            {!open && giftNames ? (
              <View style={{ flexDirection: "row", gap: 4 }}>
                <View style={{ paddingTop: 2 }}>
                  <Icon name="gift" size={13} color={theme.tint} />
                </View>
                <Text variant="footnote" tone="tint" style={{ flex: 1 }}>
                  {giftNames}
                </Text>
              </View>
            ) : null}
          </View>
          <View style={styles.rowEnd}>
            <RsvpPill status={person.rsvp_status} shaded={shaded} />
            <Icon name={open ? "chevronUp" : "chevronDown"} size={14} color={theme.textTertiary} />
          </View>
        </Pressable>
        <View style={{ paddingTop: 11 }}>
          <IconButton
            icon={copied ? "check" : "link"}
            size={18}
            accessibilityLabel={copied ? "Copied" : `Copy ${firstName(person.name)}'s link`}
            onPress={copy}
          />
        </View>
      </View>
      {open ? (
        <View style={styles.opened}>
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Contact guest={person} everyone={data.guests} />
            </View>
            <MoreMenu data={data} guest={person} />
          </View>
          <GuestActions data={data} guest={person} inRow />
          <BounceAlert guest={person} onFix={() => editGuest(data, person.id)} />
          <Timeline data={data} guest={person} />
          <Gifts guest={person} info={data.guestGifts} />
          <GuestHistory entries={person.other_events ?? []} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  largeAvatar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  name: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  actions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
  bounce: { flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
  fact: { flexDirection: "row", gap: spacing.md },
  gift: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  giftIcon: { width: 36, height: 36, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  padded: { padding: spacing.md, gap: spacing.sm },
  personRow: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: spacing.md, padding: spacing.md, paddingRight: spacing.sm },
  rowEnd: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 32 },
  opened: { gap: spacing.lg, paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.lg },
  answer: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md },
  answerIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  step: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44, paddingVertical: spacing.xs },
  stepIcon: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  stepArrow: { width: 12, alignItems: "center" },
});
