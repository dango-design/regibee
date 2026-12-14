// One guest's details, opened from their row in an event's guest list: the
// website's guest dialog (GuestDialog in src/components/event-guest-manager.tsx),
// with the same fields, words and server actions.
//
// Each person in a family is their own guest (src/lib/households.ts). The
// family card (FamilyCard, the website's GuestFamilyCard) shows the whole
// family, this guest included: its name, its people in order, and Add person.
//
// The name, email, phone, Child, RSVP, "People per RSVP", the family's name
// and order and anyone typed in to add to the family save together with Save
// in the header. Leaving with changes asks first. Tags save as they're
// changed, as on the website. Sending, texting, messaging, the "Invited"
// choice (in person or by mail, @shared/event-sends), and the family card's
// rare changes, taking someone out and setting everyone's RSVP, act at once,
// after the card asks.

import * as Clipboard from "expo-clipboard";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Linking, Platform, Share, View } from "react-native";
import { ScrollViewContainer } from "react-native-reorderable-list";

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
import { isRequest } from "@shared/event-rsvp-rules";
import { cleanHouseholdName, defaultHouseholdName, familyLimitOptions, familyOf } from "@shared/households";
import { INVITE_METHODS, readInviteMethod } from "@shared/event-sends";
import { MAX_MESSAGE_BODY_LENGTH, MAX_MESSAGE_SUBJECT_LENGTH } from "@shared/event-updates";
import type { GuestTag } from "@shared/guest-tags";
import { cleanPhone, MAX_PHONE_LENGTH, smsLink, textInviteMessage } from "@shared/text-invites";

import { ChoiceSheet } from "@/components/choice-sheet";
import { PreviewEmailToggle } from "@/components/event/email-preview";
import { GuestFollow } from "@/components/event/guest-follow";
import { FamilyCard } from "@/components/event/family-card";
import { membersToSend, type MemberDraft } from "@/components/event/family-members";
import { GuestHistory } from "@/components/event/guest-history";
import { GuestTagsEditor } from "@/components/event/guest-tags";
import { HeaderMenu } from "@/components/header-menu";
import { KeyboardScrollView } from "@/components/keyboard";
import { NavRow } from "@/components/nav-row";
import { SegmentedControl } from "@/components/segmented-control";
import { Button, Divider, EmptyState, ErrorState, Field, haptic, IconButton, LoadingState, Section, SwitchRow, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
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
  const [kid, setKid] = useState(Boolean(guest.is_kid));
  // How many people this guest can RSVP for: null uses the event's limit, or the family's size.
  const [ownLimit, setOwnLimit] = useState<number | null>(guest.max_party_size ?? null);
  const eventLimit = data.event.max_party_size || 1;
  // The guest's whole family, them included, in the family's order
  // (src/lib/households.ts). A guest on their own is a family of one.
  const family = guest.household_id ? familyOf(guest, data.guests) : [guest];
  const inFamily = family.length >= 2;
  const savedOrder = family.map((g) => g.id);
  const savedKey = savedOrder.join(",");
  // The order the host dragged the family into, until it's saved. A new
  // order from the server, after a save or a change elsewhere, replaces it.
  const [dragged, setDragged] = useState({ key: savedKey, ids: savedOrder });
  const order = dragged.key === savedKey ? dragged.ids : savedOrder;
  const orderChanged = order.join(",") !== savedKey;
  const byId = new Map(family.map((g) => [g.id, g]));
  const people = order.map((id) => byId.get(id)).filter((g) => g !== undefined);
  // The family's own name, or "" for the one made from its people (events.updateFamily).
  const [familyName, setFamilyName] = useState(guest.household_name ?? "");
  const nameChanged = cleanHouseholdName(familyName) !== (guest.household_name ?? null);
  // People typed in to add to the family, saved with Save (events.addToFamily).
  const [drafts, setDrafts] = useState<MemberDraft[]>([]);
  const typedMembers = membersToSend(drafts);
  const defaultName = defaultHouseholdName([...people, ...typedMembers]);
  const limitOptions = inFamily
    ? familyLimitOptions(family.length, guest.max_party_size, MAX_PARTY_SIZE_LIMIT)
    : guestPartyLimitOptions(eventLimit, guest.max_party_size);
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
    kid !== Boolean(guest.is_kid);
  const rsvpChanged = rsvp !== guest.rsvp_status;
  const adding = typedMembers.length > 0;
  const familyChanged = adding || (inFamily && orderChanged) || ((inFamily || adding) && nameChanged);
  const unsaved = detailsChanged || rsvpChanged || familyChanged || (writing && messageBody.trim() !== "");

  // Leaving with changes asks first. After a save or a removal, `leave`
  // lets the screen go back with nothing in the way.
  const leave = useUnsavedChangesWarning(unsaved);
  const close = () => {
    leave();
    router.back();
  };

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
    const badEmail = typedMembers.find((m) => m.email && !isEmail(m.email));
    if (badEmail) {
      setError(`${badEmail.name}'s email doesn't look right.`);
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
            kid,
          });
        }
        if (rsvpChanged) await run("events.setGuestRsvp", data.event.id, guest.id, rsvp);
        if (adding) {
          await run("events.addToFamily", data.event.id, guest.id, typedMembers.map(({ id: _id, ...person }) => person));
        }
        if ((inFamily || adding) && (nameChanged || orderChanged)) {
          await run("events.updateFamily", data.event.id, guest.id, {
            ...(nameChanged ? { name: cleanHouseholdName(familyName) } : {}),
            ...(inFamily && orderChanged ? { order } : {}),
          });
        }
      },
      close,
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

  /** Takes someone out of the family, after the card asked. They keep their own link and answer. */
  function takeOut(personId: string) {
    attempt("family", () => run("events.leaveFamily", data.event.id, personId));
  }

  /** Gives everyone in the family one answer, after the card asked. */
  function setEveryone(answer: RsvpStatus) {
    attempt(
      "family",
      async () => {
        // A request to join is approved or declined, never set by hand.
        for (const person of family.filter((g) => !isRequest(g.rsvp_status))) {
          await run("events.setGuestRsvp", data.event.id, person.id, answer);
        }
      },
      () => setRsvp(answer),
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
              close();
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
          // Removing a guest is rare, so it waits in the header's "…" menu
          // beside Save, as the website keeps it in its dialog's "…" menu.
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <HeaderMenu
                accessibilityLabel="More actions"
                title={guest.name}
                choices={[{ label: "Remove guest", icon: "personRemove", destructive: true, onPress: () => busy === null && confirmRemove() }]}
              />
              <Button title="Save" size="small" loading={busy === "save"} disabled={!detailsChanged && !rsvpChanged && !familyChanged} onPress={save} />
            </View>
          ),
        }}
      />
      <KeyboardScrollView
        // The family card drags people inside the page (FamilyCard), which
        // needs this kind of scroll view.
        ScrollViewComponent={ScrollViewContainer as never}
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
          {data.event.ask_kids || guest.is_kid ? (
            <Section>
              <SwitchRow label="Child" value={kid} onValueChange={setKid} />
            </Section>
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
          {guest.rsvp_note ? (
            <Text variant="footnote" tone="secondary">
              Their note: “{guest.rsvp_note}”
            </Text>
          ) : null}
        </View>

        <GuestHistory entries={guest.other_events ?? []} />

        <FamilyCard
          current={guest.id}
          people={people}
          onReorder={(ids) => setDragged({ key: savedKey, ids })}
          name={familyName}
          onNameChange={setFamilyName}
          defaultName={defaultName}
          drafts={drafts}
          onDraftsChange={setDrafts}
          onOpenPerson={(id) => router.push({ pathname: "/event-guest", params: { eventId: data.event.id, guestId: id } })}
          onTakeOut={takeOut}
          onSetEveryone={setEveryone}
          busy={busy !== null}
          footer={
            <ValueRow
              label={inFamily ? "Can the family add more people?" : "People per RSVP"}
              value={
                inFamily
                  ? (limitOptions.find((o) => o.limit === ownLimit)?.label ?? "Nobody else")
                  : ownLimit === null
                    ? `${partyLimitText(eventLimit)} (event's limit)`
                    : partyLimitText(ownLimit)
              }
              onPress={() => setChoosingLimit(true)}
            />
          }
        />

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
              They get this by email, and see it on their invitation under “Updates from the host”.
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
            <PreviewEmailToggle
              action="emailPreviews.previewEventMessage"
              args={[data.event.id, { subject, body: messageBody }]}
            />
            <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end", flexWrap: "wrap" }}>
              <Button title="Cancel" size="small" variant="ghost" disabled={busy === "message"} onPress={() => setWriting(false)} />
              <Button title="Send" icon="send" size="small" loading={busy === "message"} onPress={sendMessage} />
            </View>
          </View>
        ) : null}
      </KeyboardScrollView>

      <ChoiceSheet
        visible={choosingLimit}
        onClose={() => setChoosingLimit(false)}
        title={inFamily ? "Can the family add more people?" : "People per RSVP"}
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
