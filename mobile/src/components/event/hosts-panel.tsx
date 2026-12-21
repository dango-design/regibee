// "Hosts" on an event's page: the owner and co-hosts with what each can do,
// inviting another, and taking back invitations. The website's EventCoHosts
// (src/components/event-co-hosts.tsx), with the same actions and rules
// (src/lib/event-host-roles.ts). Changing a role, handing the event off,
// removing, leaving and taking back an invitation are in each row's "…"
// menu, so they can't be tapped by accident. The fields for inviting someone
// stay behind a button.

import * as Clipboard from "expo-clipboard";
import { useEffect, useRef, useState } from "react";
import { Alert, View } from "react-native";

import type { EventPageData } from "@shared/events-page-types";
import { isEmail } from "@shared/events";
import { accountsOnLine } from "@shared/shown-hosts";
import {
  CO_HOST_ROLES,
  canEditEvent,
  canLeave,
  canManageHost,
  coHostRoleLabel,
  handOffWarning,
  pageRole,
  readCoHostRole,
  roleChanges,
  type CoHostRole,
} from "@shared/event-host-roles";
import { offerPhotoAsk } from "@shared/photo-ask";

import { PreviewEmailToggle } from "@/components/event/email-preview";
import { ChoiceSheet } from "@/components/choice-sheet";
import { HeaderMenu } from "@/components/header-menu";
import type { HeaderMenuChoice } from "@/components/header-menu";
import { ValueRow } from "@/components/value-row";
import { Button, Card, Divider, Field, haptic, Text } from "@/components/ui";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { SITE_URL } from "@/lib/supabase";
import { spacing, useTheme } from "@/lib/theme";

const ROLE_ICONS = { view: "eye", plan: "checklist", add_guests: "personAdd", manage_guests: "people", edit: "edit" } as const satisfies Record<CoHostRole, string>;

export function HostsPanel({ data, onLeft }: { data: EventPageData; onLeft: () => void }) {
  const { run } = useRunEventAction();
  const theme = useTheme();
  const { event, hosts, invites, viewerId } = data;
  const onInvitation = accountsOnLine(event.hosts_shown);
  const viewerRole = pageRole(data);
  const canInvite = canEditEvent(viewerRole);
  const [inviting, setInviting] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<CoHostRole>("edit");
  const [choosingRole, setChoosingRole] = useState(false);
  // What's working: sending an invite, making a link, or a change from a row's menu.
  const [busy, setBusy] = useState<"invite" | "link" | "row" | null>(null);
  // "Copied" shows on the link button for two seconds.
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
  }, []);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);

  async function attempt(work: () => Promise<unknown>, success?: string, key: "invite" | "row" = "row") {
    setBusy(key);
    setNotice(null);
    try {
      offerPhotoAsk("co-hosts", await work());
      haptic("success");
      if (success) setNotice({ text: success, error: false });
      return true;
    } catch (e) {
      setNotice({ text: errorMessage(e), error: true });
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function invite() {
    const address = email.trim();
    if (!isEmail(address)) {
      setNotice({ text: "That email address doesn't look right.", error: true });
      return;
    }
    if (await attempt(() => run("events.inviteCoHost", event.id, address, role), `Invited ${address} to co-host`, "invite")) {
      setEmail("");
      setInviting(false);
    }
  }

  // Like the website: the link is copied, the button says so, and the line under it says how long it works.
  async function copyLink() {
    setBusy("link");
    setNotice(null);
    try {
      const made = await run<{ token: string }>("events.createCoHostLink", event.id, role);
      const { token } = made;
      offerPhotoAsk("co-hosts", made);
      await Clipboard.setStringAsync(`${SITE_URL}/host-invite/${token}`);
      haptic("success");
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
      setNotice({ text: "Co-host link copied. It works for 14 days.", error: false });
    } catch (e) {
      setNotice({ text: errorMessage(e) || "The link wasn't made. Try again.", error: true });
    } finally {
      setBusy(null);
    }
  }

  function confirmRemove(host: { userId: string; name: string }) {
    const leaving = host.userId === viewerId;
    // The same words as the website's dialog.
    Alert.alert(
      leaving ? "Leave this event?" : `Remove ${host.name} as a co-host?`,
      leaving
        ? "You'll stop seeing the event's guest list and RSVPs. The owner can invite you again."
        : "They'll stop seeing the event's guest list and RSVPs. You can invite them again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: leaving ? "Leave" : "Remove",
          style: "destructive",
          onPress: async () => {
            const done = await attempt(() => run("events.removeCoHost", event.id, host.userId));
            if (done && leaving) onLeft();
          },
        },
      ]
    );
  }

  function confirmHandOff(host: { userId: string; name: string }) {
    Alert.alert(`Make ${host.name} the owner?`, handOffWarning(host.name), [
      { text: "Cancel", style: "cancel" },
      {
        text: "Make owner",
        onPress: () => attempt(() => run("events.handOffEvent", event.id, host.userId), `${host.name} is the owner now`),
      },
    ]);
  }

  return (
    <Card>
      <Text variant="headline">Hosts</Text>
      <View style={{ gap: spacing.sm }}>
        {hosts.map((host) => {
          const isViewer = host.userId === viewerId;
          const choices: HeaderMenuChoice[] = canManageHost(viewerRole, { isOwner: host.isOwner, isViewer })
            ? [
                ...roleChanges(readCoHostRole(host.role), host.name).map((change) => ({
                  label: change.label,
                  icon: ROLE_ICONS[change.role],
                  onPress: () => attempt(() => run("events.setCoHostRole", event.id, host.userId, change.role), change.done),
                })),
                { label: "Make owner", icon: "star", onPress: () => confirmHandOff(host) },
                { label: "Remove co-host", icon: "personRemove", destructive: true, onPress: () => confirmRemove(host) },
              ]
            : isViewer && canLeave(viewerRole)
              ? [{ label: "Leave this event", icon: "personRemove", destructive: true, onPress: () => confirmRemove(host) }]
              : [];
          return (
            <View key={host.userId} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 36 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="subhead">
                  {host.name}
                  {isViewer ? " (you)" : ""}
                  <Text variant="subhead" tone="tertiary">
                    {` · ${host.isOwner ? "Owner" : coHostRoleLabel(readCoHostRole(host.role))}`}
                  </Text>
                </Text>
                {/* Who guests see as a host, so it's clear the others only help (accountsOnLine). */}
                {onInvitation?.has(host.userId) ? (
                  <Text variant="caption" style={{ color: theme.tint, fontWeight: "600" }}>
                    On the invitation
                  </Text>
                ) : null}
              </View>
              {choices.length > 0 ? (
                <HeaderMenu
                  size="small"
                  accessibilityLabel={`More actions for ${isViewer ? "you" : host.name}`}
                  title={host.name}
                  choices={choices}
                />
              ) : null}
            </View>
          );
        })}
        {invites.map((pending) => (
          <View key={pending.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 36 }}>
            <Text variant="subhead" tone="secondary" style={{ flex: 1 }} numberOfLines={1}>
              {pending.email ?? "Shared link"} · invited · {coHostRoleLabel(readCoHostRole(pending.role))}
            </Text>
            {canInvite ? (
              <HeaderMenu
                size="small"
                accessibilityLabel={`More actions for the invitation${pending.email ? ` to ${pending.email}` : ""}`}
                title={pending.email ?? "Shared link"}
                choices={[
                  {
                    label: "Cancel invitation",
                    icon: "close",
                    destructive: true,
                    // Asks first. Cancelling deletes the invitation, so its link stops working.
                    onPress: () =>
                      Alert.alert("Cancel this invitation?", "The link in it stops working.", [
                        { text: "Keep it", style: "cancel" },
                        {
                          text: "Cancel invitation",
                          style: "destructive",
                          onPress: () => attempt(() => run("events.revokeCoHostInvite", event.id, pending.id)),
                        },
                      ]),
                  },
                ]}
              />
            ) : null}
          </View>
        ))}
      </View>
      {canInvite && !inviting ? (
        <Button
          title="Invite a co-host"
          icon="personAdd"
          size="medium"
          variant="secondary"
          onPress={() => {
            setNotice(null);
            setInviting(true);
          }}
        />
      ) : null}
      {canInvite && inviting ? (
        // What they can do, then who, then send: the same order as the website.
        <View style={{ gap: spacing.md }}>
          <Divider />
          <Text variant="subhead" style={{ fontWeight: "600" }} accessibilityRole="header">
            Invite a co-host
          </Text>
          <ValueRow label="What they can do" value={coHostRoleLabel(role)} onPress={() => setChoosingRole(true)} />
          <ChoiceSheet
            visible={choosingRole}
            onClose={() => setChoosingRole(false)}
            title="What can they do?"
            choices={CO_HOST_ROLES.map((choice) => ({
              key: choice.value,
              label: choice.label,
              detail: choice.hint,
              selected: choice.value === role,
              onPress: () => setRole(choice.value),
            }))}
          />
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="their@email.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="emailAddress"
            autoFocus
            returnKeyType="send"
            onSubmitEditing={invite}
          />
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center", flexWrap: "wrap" }}>
            <Button title="Send invite" icon="send" size="medium" loading={busy === "invite"} disabled={!email.trim() || busy !== null} onPress={invite} />
            <Button
              title={copied ? "Copied" : "Copy co-host link"}
              icon={copied ? "check" : "link"}
              size="medium"
              variant="ghost"
              loading={busy === "link"}
              disabled={busy !== null}
              onPress={copyLink}
            />
            <Button
              title="Cancel"
              size="medium"
              variant="ghost"
              disabled={busy !== null}
              onPress={() => {
                setEmail("");
                setNotice(null);
                setInviting(false);
              }}
            />
          </View>
          <PreviewEmailToggle action="emailPreviews.previewCoHostInvite" args={[event.id, role]} />
        </View>
      ) : null}
      {notice ? (
        <Text variant="footnote" tone={notice.error ? "danger" : "success"} accessibilityLiveRegion="polite">
          {notice.text}
        </Text>
      ) : null}
      <PhotoAskLine spot="co-hosts" />
    </Card>
  );
}
