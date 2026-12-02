// "Hosts" on an event's page: the owner and co-hosts with what each can do,
// inviting another, and taking back invitations. The website's EventCoHosts
// (src/components/event-co-hosts.tsx), with the same actions and rules
// (src/lib/event-host-roles.ts). Changing a role, handing the event off,
// removing, leaving and taking back an invitation are in each row's "…"
// menu, so they can't be tapped by accident.

import * as Clipboard from "expo-clipboard";
import { useState } from "react";
import { Alert, Share, View } from "react-native";

import type { EventPageData } from "@shared/events-page-types";
import { isEmail } from "@shared/events";
import {
  CO_HOST_ROLES,
  canEditEvent,
  canLeave,
  canManageHost,
  coHostRoleLabel,
  handOffWarning,
  pageRole,
  readCoHostRole,
  type CoHostRole,
} from "@shared/event-host-roles";

import { HeaderMenu } from "@/components/header-menu";
import type { HeaderMenuChoice } from "@/components/header-menu";
import { Button, Card, Chip, Field, haptic, IconButton, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { SITE_URL } from "@/lib/supabase";
import { spacing } from "@/lib/theme";

export function HostsPanel({ data, onLeft }: { data: EventPageData; onLeft: () => void }) {
  const { run } = useRunEventAction();
  const { event, hosts, invites, viewerId } = data;
  const viewerRole = pageRole(data);
  const canInvite = canEditEvent(viewerRole);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<CoHostRole>("edit");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);

  async function attempt(work: () => Promise<unknown>, success?: string) {
    setBusy(true);
    setNotice(null);
    try {
      await work();
      haptic("success");
      if (success) setNotice({ text: success, error: false });
      return true;
    } catch (e) {
      setNotice({ text: errorMessage(e), error: true });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function invite() {
    const address = email.trim();
    if (!isEmail(address)) {
      setNotice({ text: "That email address doesn't look right.", error: true });
      return;
    }
    if (await attempt(() => run("events.inviteCoHost", event.id, address, role), `Invited ${address} to co-host`)) setEmail("");
  }

  async function copyLink() {
    setBusy(true);
    setNotice(null);
    try {
      const { token } = await run<{ token: string }>("events.createCoHostLink", event.id, role);
      const url = `${SITE_URL}/host-invite/${token}`;
      await Clipboard.setStringAsync(url);
      haptic("success");
      Alert.alert("Co-host link copied. It works for 14 days.", url, [
        { text: "OK" },
        { text: "Share", onPress: () => Share.share({ message: url }) },
      ]);
    } catch (e) {
      setNotice({ text: errorMessage(e) || "The link wasn't made. Try again.", error: true });
    } finally {
      setBusy(false);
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
          const hostRole = host.isOwner ? "owner" : readCoHostRole(host.role);
          const choices: HeaderMenuChoice[] = canManageHost(viewerRole, { isOwner: host.isOwner, isViewer })
            ? [
                hostRole === "view"
                  ? {
                      label: "Let them edit",
                      icon: "edit",
                      onPress: () => attempt(() => run("events.setCoHostRole", event.id, host.userId, "edit"), `${host.name} can edit now`),
                    }
                  : {
                      label: "Change to view only",
                      icon: "eye",
                      onPress: () =>
                        attempt(() => run("events.setCoHostRole", event.id, host.userId, "view"), `${host.name} can only view now`),
                    },
                { label: "Make owner", icon: "star", onPress: () => confirmHandOff(host) },
                { label: "Remove co-host", icon: "personRemove", destructive: true, onPress: () => confirmRemove(host) },
              ]
            : isViewer && canLeave(viewerRole)
              ? [{ label: "Leave this event", icon: "personRemove", destructive: true, onPress: () => confirmRemove(host) }]
              : [];
          return (
            <View key={host.userId} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 36 }}>
              <Text variant="subhead" style={{ flex: 1 }}>
                {host.name}
                {isViewer ? " (you)" : ""}
                <Text variant="subhead" tone="tertiary">
                  {` · ${host.isOwner ? "Owner" : coHostRoleLabel(readCoHostRole(host.role))}`}
                </Text>
              </Text>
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
                    onPress: () => attempt(() => run("events.revokeCoHostInvite", event.id, pending.id)),
                  },
                ]}
              />
            ) : null}
          </View>
        ))}
      </View>
      {canInvite ? (
        <>
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Invite a co-host"
                value={email}
                onChangeText={setEmail}
                placeholder="their@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="send"
                onSubmitEditing={invite}
              />
            </View>
            <IconButton icon="send" accessibilityLabel="Send co-host invitation" onPress={invite} />
          </View>
          <View accessibilityRole="radiogroup" accessibilityLabel="What co-hosts you invite can do" style={{ flexDirection: "row", gap: spacing.sm }}>
            {CO_HOST_ROLES.map((option) => (
              <Chip key={option.value} label={option.label} selected={role === option.value} onPress={() => setRole(option.value)} />
            ))}
          </View>
          <Button title="Copy co-host link" icon="link" size="small" variant="ghost" disabled={busy} onPress={copyLink} />
        </>
      ) : null}
      {notice ? (
        <Text variant="footnote" tone={notice.error ? "danger" : "success"} accessibilityLiveRegion="polite">
          {notice.text}
        </Text>
      ) : null}
    </Card>
  );
}
