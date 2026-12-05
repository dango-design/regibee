// One guest's details, opened from their row in an event's guest list: the
// website's guest dialog (GuestDialog in src/components/event-guest-manager.tsx),
// with the same fields, words and server actions.
//
// The name, email, phone, RSVP, people and "People per RSVP" save together
// with Save in the header. Leaving with changes asks first. Tags save as
// they're changed, as on the website. Sending, texting, messaging and the
// "Invited" choice (in person or by mail, @shared/event-sends) act at once.

import * as Clipboard from "expo-clipboard";
import { router, Stack, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Linking, Platform, Share, View } from "react-native";

import { canEditEvent, pageRole } from "@shared/event-host-roles";
import {
  guestPartyLimitOptions,
  hostRsvpChoices,
  isEmail,
  MAX_PARTY_SIZE_LIMIT,
  partyLimitText,
  RSVP_LABELS,
  type RsvpStatus,
} from "@shared/events";
import { canEmail } from "@shared/guest-emails";
import { EMAIL_OPEN_HINT, guestTimeline, seenState } from "@shared/guest-opens";
import { bounceNote } from "@shared/email-bounces";
import { partyLimitFor } from "@shared/event-rsvp-rules";
import {
  extraSpots,
  goingMembers,
  householdLimit,
  householdLimitOptions,
  initialGoing,
  isHousehold,
} from "@shared/households";
import { INVITE_METHODS, readInviteMethod } from "@shared/event-sends";
import { MAX_MESSAGE_BODY_LENGTH, MAX_MESSAGE_SUBJECT_LENGTH } from "@shared/event-updates";
import type { GuestTag } from "@shared/guest-tags";
import { cleanPhone, MAX_PHONE_LENGTH, smsLink, textInviteMessage } from "@shared/text-invites";

import { ChoiceSheet } from "@/components/choice-sheet";
import { GuestFollow } from "@/components/event/guest-follow";
import {
  FamilyMembersEditor,
  FamilyPicker,
  draftFromMember,
  memberDraft,
  membersToSend,
  type MemberDraft,
} from "@/components/event/family-members";
import { hostMembers } from "@shared/family-emails";
import { GuestTagsEditor } from "@/components/event/guest-tags";
import { KeyboardScrollView } from "@/components/keyboard";
import { NavRow } from "@/components/nav-row";
import { SegmentedControl } from "@/components/segmented-control";
import { Button, Divider, EmptyState, ErrorState, Field, haptic, IconButton, LoadingState, Section, Stepper, Text } from "@/components/ui";
import { ValueRow } from "@/components/value-row";
import { errorMessage } from "@/lib/data";
import { useEventPage, useRunEventAction } from "@/lib/events-data";
import { pageContent } from "@/lib/layout";
import { SITE_URL } from "@/lib/supabase";
import { spacing, useTheme } from "@/lib/theme";

function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function EventGuestScreen() {
  const { eventId, guestId } = useLocalSearchParams<{ eventId: string; guestId: string }>();
  const theme = useTheme();
  const page = useEventPage(eventId);
  const data = page.data;
  const guest = data?.guests.find((g) => g.id === guestId);
  // Set once the guest is removed, so the screen closes instead of saying they're gone.
  const [removed, setRemoved] = useState(false);

  let body;
  if (!data) {
    body = page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  } else if (!guest || removed) {
    body = removed ? <LoadingState /> : <EmptyState icon="error" title="This guest is gone" message="They may have been removed on another device." />;
  } else if (!canEditEvent(pageRole(data))) {
    body = <EmptyState icon="lock" title="You can't change guests" message="Ask the event's owner if you need to edit." />;
  } else {
    body = <GuestForm key={guest.id} data={data} guestId={guest.id} onRemoved={() => setRemoved(true)} />;
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: guest?.name ?? "Guest",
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

function GuestForm({
  data,
  guestId,
  onRemoved,
}: {
  data: NonNullable<ReturnType<typeof useEventPage>["data"]>;
  guestId: string;
  onRemoved: () => void;
}) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  // The guest as last loaded. Saving reloads the page, so this follows.
  const guest = data.guests.find((g) => g.id === guestId)!;
  const [name, setName] = useState(guest.name);
  const [email, setEmail] = useState(guest.email ?? "");
  const [phone, setPhone] = useState(guest.phone ?? "");
  const [rsvp, setRsvp] = useState<RsvpStatus>(guest.rsvp_status);
  const [party, setParty] = useState(Math.max(1, guest.party_size || 1));
  // How many people this guest can RSVP for: null uses the event's limit.
  const [ownLimit, setOwnLimit] = useState<number | null>(guest.max_party_size ?? null);
  const eventLimit = data.event.max_party_size || 1;
  // A family's people (src/lib/households.ts): as saved, and as the host edits them.
  // Each person's own address comes from the host's loader (src/lib/family-emails.ts).
  const saved = hostMembers(guest.members);
  const family = isHousehold(saved);
  const [drafts, setDrafts] = useState<MemberDraft[]>(() => (family ? saved.map(draftFromMember) : []));
  const typedMembers = membersToSend(drafts);
  const membersChanged =
    JSON.stringify(typedMembers.map((d) => [d.id ?? null, d.name, d.kid, d.email])) !==
    JSON.stringify(saved.map((m) => [m.id, m.name, Boolean(m.kid), m.email ?? null]));
  const limit = family ? householdLimit(eventLimit, ownLimit, saved.length) : partyLimitFor(eventLimit, ownLimit);
  const limitOptions = family
    ? householdLimitOptions(saved.length, guest.max_party_size, MAX_PARTY_SIZE_LIMIT)
    : guestPartyLimitOptions(eventLimit, guest.max_party_size);
  // Who's going, and the others they bring.
  const [going, setGoing] = useState<string[]>(() => initialGoing(saved));
  const [extras, setExtras] = useState(() =>
    Math.min(Math.max(guest.party_size - goingMembers(saved).length, 0), extraSpots(limit, saved.length)),
  );
  const [choosingLimit, setChoosingLimit] = useState(false);
  // How the host invites them: by email or text, or in person or by mail, so sends skip them
  // (@shared/event-sends). Only with a website that has the composer.
  const [choosingMethod, setChoosingMethod] = useState(false);
  const inviteMethod = readInviteMethod(guest.invite_method);
  const methodChoices = [{ id: null, label: "By email or text" }, ...INVITE_METHODS];
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // "Copied" shows on Share link for two seconds after copying.
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // After "Text it" opened Messages for a guest not invited yet: ask whether it went.
  const [askTexted, setAskTexted] = useState(false);
  // "Message": an email to this guest alone, while it's being written.
  const [writing, setWriting] = useState(false);
  const [subject, setSubject] = useState(`About ${data.event.title}`.slice(0, MAX_MESSAGE_SUBJECT_LENGTH));
  const [messageBody, setMessageBody] = useState("");
  // The website offers up to the guest's limit, or what the guest already has when that's more.
  const maxParty = Math.max(limit, guest.party_size || 1);
  const counted = rsvp === "yes" || rsvp === "maybe" || rsvp === "waitlist";
  const link = `${SITE_URL}/e/${data.event.slug}?g=${encodeURIComponent(guest.token)}`;

  useEffect(() => () => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
  }, []);

  // An email from the guest's account is theirs to change, not the host's.
  const detailsChanged =
    name.trim() !== guest.name ||
    (!guest.from_account && (email.trim().toLowerCase() || null) !== guest.email) ||
    (phone.trim() || null) !== (guest.phone ?? null) ||
    ownLimit !== (guest.max_party_size ?? null) ||
    membersChanged;
  // The number of people only counts for a guest who is, might be or wants to be coming.
  const familySize = going.length + extras;
  const rsvpChanged =
    rsvp !== guest.rsvp_status ||
    (counted &&
      (family
        ? familySize !== guest.party_size || going.join() !== goingMembers(saved).map((m) => m.id).join()
        : party !== guest.party_size));
  const unsaved = detailsChanged || rsvpChanged || (writing && messageBody.trim() !== "");

  // Leaving with changes asks first. Once the host chose to leave, or saved,
  // the screen goes back with nothing in the way.
  const [leaving, setLeaving] = useState(false);
  const repeatLeave = useRef<(() => void) | null>(null);
  usePreventRemove(unsaved && !leaving, ({ repeat }) => {
    Alert.alert("Discard your changes?", "What you changed for this guest isn't saved.", [
      { text: "Keep editing", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: () => {
          repeatLeave.current = repeat;
          setLeaving(true);
        },
      },
    ]);
  });
  useEffect(() => {
    if (!leaving) return;
    if (repeatLeave.current) repeatLeave.current();
    else router.back();
  }, [leaving]);

  async function attempt(key: string, work: () => Promise<unknown>, after?: () => void) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await work();
      haptic("success");
      after?.();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  function save() {
    if (!name.trim()) {
      setError("Add the guest's name.");
      return;
    }
    if (!guest.from_account && email.trim() && !isEmail(email.trim())) {
      setError("That email address doesn't look right.");
      return;
    }
    if (cleanPhone(phone) === "invalid") {
      setError("That phone number doesn't look right.");
      return;
    }
    if (family && rsvpChanged && (rsvp === "yes" || rsvp === "maybe") && going.length === 0) {
      setError("Pick who's coming, or choose Can't go.");
      return;
    }
    attempt(
      "save",
      async () => {
        if (detailsChanged) {
          await run("events.updateEventGuest", data.event.id, guest.id, {
            name: name.trim(),
            email: email.trim() || null,
            phone: phone.trim() || null,
            maxPartySize: ownLimit,
            ...(membersChanged && { members: typedMembers.length >= 2 ? typedMembers : null }),
          });
        }
        if (rsvpChanged) {
          if (family) await run("events.setGuestRsvp", data.event.id, guest.id, rsvp, familySize, going);
          else await run("events.setGuestRsvp", data.event.id, guest.id, rsvp, party);
        }
      },
      () => setLeaving(true),
    );
  }

  /**
   * Opens the phone's messaging app with the guest's own link in a text
   * (src/lib/text-invites.ts). Regibee sends nothing itself. The number in the
   * field fills in the recipient; with none, the host picks who to send it to.
   * Regibee can't tell whether the text went, so a guest not invited yet counts
   * as invited only once the host says they sent it, as on the website.
   */
  async function textIt() {
    const text = textInviteMessage({ eventTitle: data.event.title, hostName: data.event.hosted_by, url: link });
    // The number in the field, even before it's saved.
    const typed = cleanPhone(phone);
    const href = smsLink(typed && typed !== "invalid" ? typed : null, text, Platform.OS === "android" ? "android" : "ios");
    try {
      await Linking.openURL(href);
    } catch {
      setError("This phone can't send texts.");
      return;
    }
    if (!guest.invited_at) setAskTexted(true);
  }

  async function copyLink() {
    await Clipboard.setStringAsync(link);
    haptic("success");
    setCopied(true);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 2000);
  }

  function sendMessage() {
    if (!messageBody.trim()) {
      setError("Write your message.");
      return;
    }
    attempt(
      "message",
      () =>
        run("eventMessages.sendEventMessage", data.event.id, {
          audience: "going",
          guestId: guest.id,
          subject,
          body: messageBody,
        }),
      () => {
        setWriting(false);
        setMessageBody("");
        setNotice(`Sent to ${guest.name}`);
      },
    );
  }

  function confirmRemove() {
    Alert.alert(`Remove ${guest.name}?`, undefined, [
      { text: "Keep", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () =>
          attempt(
            "remove",
            () => run("events.removeEventGuest", data.event.id, guest.id),
            () => {
              onRemoved();
              setLeaving(true);
            },
          ),
      },
    ]);
  }

  // Everything that has happened with the invitation, as on the website's guest dialog.
  const steps = guestTimeline(guest).map((step) => `${step.label} ${formatShortDate(step.at)}`);
  const status =
    steps.length === 0
      ? guest.invited_at
        ? "No reply yet"
        : "Not invited yet"
      : guest.rsvp_status === "pending"
        ? `${steps.join(" · ")} · No reply yet`
        : steps.join(" · ");
  const seen = seenState(guest);

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => <Button title="Save" size="small" loading={busy === "save"} disabled={!detailsChanged && !rsvpChanged} onPress={save} />,
        }}
      />
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 80 })}
      >
        <View style={{ gap: spacing.sm }}>
          <Text variant="footnote" tone="tertiary">
            {status}
          </Text>
          {bounceNote(guest) ? (
            <Text variant="footnote" tone="danger">
              {bounceNote(guest)}
            </Text>
          ) : seen === "email_opened" ? (
            <Text variant="footnote" tone="tertiary">
              {EMAIL_OPEN_HINT}
            </Text>
          ) : null}
          {guest.follow ? <GuestFollow guest={guest} follow={guest.follow} /> : null}
        </View>

        {error ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}

        <View style={{ gap: spacing.md }}>
          <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={100} />
          {guest.from_account ? (
            <View style={{ gap: 2 }}>
              <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
                Email
              </Text>
              <Text variant="callout" tone={guest.email ? undefined : "tertiary"}>
                {guest.email ?? "Private"}
              </Text>
              <Text variant="footnote" tone="tertiary">
                {guest.email_hidden ? "Private to them. Invitations still reach it." : "Only they can change it."}
              </Text>
            </View>
          ) : (
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
            />
          )}
          <Field
            label="Phone (optional)"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            maxLength={MAX_PHONE_LENGTH}
            hint="For texting them their link. Only hosts see it."
          />
          {drafts.length > 0 ? (
            <FamilyMembersEditor members={drafts} onChange={setDrafts} />
          ) : (
            <Button
              title="Add family members"
              icon="people"
              size="small"
              variant="secondary"
              style={{ alignSelf: "flex-start" }}
              onPress={() => setDrafts([memberDraft(name.trim()), memberDraft()])}
            />
          )}
          {drafts.length > 0 && typedMembers.length < 2 ? (
            <Text variant="footnote" tone="tertiary">
              Add two or more people to make this one invitation for a family.
            </Text>
          ) : null}
        </View>

        <View style={{ gap: spacing.md }}>
          <View style={{ gap: spacing.sm }}>
            <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
              RSVP
            </Text>
            <SegmentedControl
              accessibilityLabel="RSVP"
              options={hostRsvpChoices(guest.rsvp_status).map((value) => ({ value, label: RSVP_LABELS[value] }))}
              value={rsvp}
              onChange={setRsvp}
            />
          </View>
          {family && counted ? <FamilyPicker members={saved} going={going} onChange={setGoing} /> : null}
          {family && counted && extraSpots(limit, saved.length) > 0 ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text variant="callout">Anyone else coming?</Text>
              <Stepper value={extras} onChange={setExtras} min={0} max={extraSpots(limit, saved.length)} label="Anyone else coming?" />
            </View>
          ) : null}
          {!family && counted && maxParty > 1 ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text variant="callout">People</Text>
              <Stepper value={party} onChange={setParty} min={1} max={maxParty} label="People" />
            </View>
          ) : null}
          <ValueRow
            label={family ? "Can they bring others?" : "People per RSVP"}
            value={
              family
                ? (limitOptions.find((o) => o.limit === ownLimit)?.label ?? "Nobody else")
                : ownLimit === null
                  ? `${partyLimitText(eventLimit)} (event's limit)`
                  : partyLimitText(ownLimit)
            }
            onPress={() => setChoosingLimit(true)}
          />
          {guest.rsvp_note ? (
            <Text variant="footnote" tone="secondary">
              Their note: “{guest.rsvp_note}”
            </Text>
          ) : null}
        </View>

        <GuestTagsEditor
          tags={data.tags ?? []}
          tagIds={guest.tag_ids ?? []}
          onAdd={async (tagName) => (await run<{ tag: GuestTag }>("guestTags.tagGuests", data.event.id, [guest.id], tagName))?.tag}
          onRemove={(tagId) => run("guestTags.untagGuests", data.event.id, [guest.id], tagId)}
        />

        <View style={{ gap: spacing.sm }}>
          <Section title="Their invitation">
            {canEmail(guest) ? (
              <>
                {inviteMethod ? null : (
                  <>
                    <NavRow
                      icon="send"
                      label={guest.invited_at ? "Send invitation again" : "Send invitation"}
                      detail={busy === "invite" ? "Sending…" : undefined}
                      onPress={() => {
                        if (busy) return;
                        attempt(
                          "invite",
                          () => run("events.sendEventInvites", data.event.id, [guest.id]),
                          () => setNotice(`Sent the invitation to ${guest.name}`),
                        );
                      }}
                    />
                    <Divider inset={52} />
                  </>
                )}
                {/* Regibee stopped emailing an address that bounced too often (@shared/email-bounces). */}
                {!guest.email_stopped ? (
                  <>
                    <NavRow
                      icon="chat"
                      label="Message"
                      onPress={() => {
                        setNotice(null);
                        setWriting(!writing);
                      }}
                    />
                    <Divider inset={52} />
                  </>
                ) : null}
              </>
            ) : null}
            <NavRow icon="link" label="Share link…" detail={copied ? "Copied" : undefined} onPress={() => setSharing(true)} />
          </Section>
          {data.sendSetup ? (
            <ValueRow
              label="Invited"
              value={methodChoices.find((m) => m.id === inviteMethod)?.label ?? "By email or text"}
              disabled={busy === "method"}
              onPress={() => setChoosingMethod(true)}
            />
          ) : null}
          {notice ? (
            <Text variant="footnote" tone="success" accessibilityLiveRegion="polite">
              {notice}
            </Text>
          ) : null}
          {askTexted ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
              <Text variant="footnote" style={{ fontWeight: "600" }}>
                Did you send it?
              </Text>
              <Button
                title="Yes, mark as invited"
                size="small"
                loading={busy === "texted"}
                onPress={() =>
                  attempt(
                    "texted",
                    () => run("events.markTextInvited", data.event.id, guest.id),
                    () => {
                      setAskTexted(false);
                      setNotice(`Marked ${guest.name} as invited`);
                    },
                  )
                }
              />
              <Button title="No" size="small" variant="ghost" onPress={() => setAskTexted(false)} />
            </View>
          ) : null}
        </View>

        {writing ? (
          <View style={{ gap: spacing.md }}>
            <Text variant="headline">Message {guest.name}</Text>
            <Text variant="footnote" tone="secondary">
              It&apos;s emailed to them, and shows on their own invitation link.
            </Text>
            <Field label="Subject" value={subject} onChangeText={setSubject} maxLength={MAX_MESSAGE_SUBJECT_LENGTH} />
            <Field
              label="Message"
              value={messageBody}
              onChangeText={setMessageBody}
              multiline
              autoFocus
              maxLength={MAX_MESSAGE_BODY_LENGTH}
              placeholder="Hope you can make it! Let me know if you can come."
            />
            <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end", flexWrap: "wrap" }}>
              <Button title="Cancel" size="small" variant="ghost" disabled={busy === "message"} onPress={() => setWriting(false)} />
              <Button title="Send" icon="send" size="small" loading={busy === "message"} onPress={sendMessage} />
            </View>
          </View>
        ) : null}

        <Button title="Remove guest" icon="personRemove" variant="danger" size="medium" loading={busy === "remove"} onPress={confirmRemove} />
      </KeyboardScrollView>

      <ChoiceSheet
        visible={choosingLimit}
        onClose={() => setChoosingLimit(false)}
        title={family ? "Can they bring others?" : "People per RSVP"}
        choices={limitOptions.map((option) => ({
          key: String(option.limit),
          label: option.label,
          selected: option.limit === ownLimit,
          onPress: () => setOwnLimit(option.limit),
        }))}
      />
      <ChoiceSheet
        visible={choosingMethod}
        onClose={() => setChoosingMethod(false)}
        title="Invited"
        choices={methodChoices.map((method) => ({
          key: method.id ?? "email",
          label: method.label,
          selected: method.id === inviteMethod,
          onPress: () => {
            if (method.id === inviteMethod) return;
            attempt("method", () => run("eventSends.setGuestInviteMethod", data.event.id, guest.id, method.id));
          },
        }))}
      />
      <ChoiceSheet
        visible={sharing}
        onClose={() => setSharing(false)}
        title={`${guest.name}'s RSVP link`}
        choices={[
          { key: "copy", label: "Copy link", onPress: copyLink },
          { key: "text", label: "Text it", detail: phone.trim() ? undefined : "You pick who to send it to", onPress: textIt },
          { key: "share", label: "Share…", onPress: () => Share.share({ message: link }) },
        ]}
      />
    </>
  );
}
