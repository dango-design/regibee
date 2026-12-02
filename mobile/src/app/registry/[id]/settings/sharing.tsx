// Who can open a list, who sees it on the owner's profile, its link and the
// groups it's shared with. Each choice saves as soon as it's picked, through
// the same server actions as the website's Settings page and Share panel
// (updateListSharing, which uses sharingColumns). Going private or public
// asks first, with the website's words (accessChangeWarning).

import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Share, View } from "react-native";

import {
  accessChangeWarning,
  listVisibility,
  profileAudience,
  profileChangeNotice,
  type ListVisibility,
  type ProfileAudience,
} from "@shared/list-access";

import { ListAccessRows } from "@/components/list-access-rows";
import { ListSettingsScreen, SaveNote, useSaveStatus } from "@/components/list-settings";
import { ProfileAudienceChips } from "@/components/profile-audience-chips";
import { Button, Divider, haptic, LoadingState, Section, SwitchRow, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useGroupChoices, useReplaceLink, useSaveGroups, useSaveListSharing } from "@/lib/settings-data";
import { registryShareUrl } from "@/lib/supabase";
import { spacing } from "@/lib/theme";
import type { RegistryDetail } from "@/lib/types";

export default function ListSharingScreen() {
  return <ListSettingsScreen title="Sharing">{(detail) => <Sharing detail={detail} />}</ListSettingsScreen>;
}

function Sharing({ detail }: { detail: RegistryDetail }) {
  const r = detail.registry;
  const isOwner = detail.role === "owner";
  const save = useSaveListSharing(r.id);
  const accessStatus = useSaveStatus();
  const profileStatus = useSaveStatus();
  // A choice being saved shows at once. Once the save is done, the list has
  // reloaded and shows what was saved, or what it was if saving failed.
  const [savingAccess, setSavingAccess] = useState<ListVisibility | null>(null);
  const [savingAudience, setSavingAudience] = useState<ProfileAudience | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const visibility = savingAccess ?? listVisibility(r);
  const audience = savingAudience ?? profileAudience(r);

  async function saveAccess(next: ListVisibility) {
    const before = { visibility, audience };
    setSavingAccess(next);
    setNotice(null);
    const ok = await accessStatus.run(() => save.mutateAsync({ visibility: next }));
    setSavingAccess(null);
    if (ok && isOwner) setNotice(profileChangeNotice(before, next, isOwner));
  }

  function chooseAccess(next: ListVisibility) {
    const warning = accessChangeWarning(visibility, next, {
      events: detail.linkedEvents.map((event) => event.title),
      onProfile: audience !== "hidden",
      isOwner,
    });
    if (!warning) {
      void saveAccess(next);
      return;
    }
    Alert.alert(warning.title, warning.text, [
      { text: "Cancel", style: "cancel" },
      { text: warning.confirm, style: next === "private" ? "destructive" : "default", onPress: () => void saveAccess(next) },
    ]);
  }

  async function chooseAudience(next: ProfileAudience) {
    setSavingAudience(next);
    await profileStatus.run(() => save.mutateAsync({ visibility, profileAudience: next }));
    setSavingAudience(null);
  }

  return (
    <>
      <View style={{ gap: spacing.sm }}>
        <Text variant="footnote" tone="secondary" style={{ fontWeight: "600", marginLeft: 4 }}>
          Who can open it
        </Text>
        <ListAccessRows value={visibility} onChange={chooseAccess} disabled={accessStatus.saving} />
        <SaveNote note={accessStatus.note ?? notice ?? undefined} error={accessStatus.error} />
      </View>

      {isOwner ? (
        <View style={{ gap: spacing.sm }}>
          <ProfileAudienceChips
            visibility={visibility}
            value={audience}
            onValueChange={(next) => void chooseAudience(next)}
            hasShippingAddress={Boolean((r.settings as Record<string, unknown> | null)?.shipping_address)}
            disabled={profileStatus.saving}
          />
          <SaveNote note={profileStatus.note} error={profileStatus.error} />
        </View>
      ) : null}

      {visibility !== "private" ? <LinkSection detail={detail} /> : null}

      {isOwner && visibility !== "private" ? <GroupsSection registryId={r.id} /> : null}
    </>
  );
}

function LinkSection({ detail }: { detail: RegistryDetail }) {
  const r = detail.registry;
  const replaceLink = useReplaceLink(r.id);
  const shareUrl = registryShareUrl(r.slug);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  function askToReplace() {
    Alert.alert("Get a new link?", "The current link will stop working for everyone who has it.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Get a new link",
        style: "destructive",
        onPress: () =>
          replaceLink.mutate(undefined, {
            onSuccess: (result) => {
              setError(null);
              Alert.alert("Done", "The old link no longer works.", [
                { text: "OK" },
                { text: "Share", onPress: () => Share.share({ message: registryShareUrl(result.slug) }) },
              ]);
            },
            onError: (e) => setError(errorMessage(e)),
          }),
      },
    ]);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600", marginLeft: 4 }}>
        Link
      </Text>
      <Section>
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <Text variant="footnote" numberOfLines={1} selectable>
            {shareUrl.replace(/^https?:\/\//, "")}
          </Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button
              title={copied ? "Copied" : "Copy link"}
              icon={copied ? "check" : "copy"}
              size="small"
              variant="secondary"
              onPress={async () => {
                await Clipboard.setStringAsync(shareUrl);
                haptic("success");
                setCopied(true);
              }}
            />
            <Button title="Get a new link" size="small" variant="ghost" loading={replaceLink.isPending} onPress={askToReplace} />
          </View>
        </View>
      </Section>
      {error ? (
        <Text variant="footnote" tone="danger" style={{ marginLeft: 4 }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

// "Share with a group". Each switch saves as soon as it's turned.
function GroupsSection({ registryId }: { registryId: string }) {
  const choices = useGroupChoices(registryId, true);
  const save = useSaveGroups(registryId);
  const status = useSaveStatus();
  const [chosen, setChosen] = useState<Set<string> | null>(null);
  const selected = chosen ?? new Set(choices.data?.sharedWith ?? []);
  const groups = choices.data?.groups ?? [];

  async function toggle(groupId: string, on: boolean) {
    const before = selected;
    const next = new Set(selected);
    if (on) next.add(groupId);
    else next.delete(groupId);
    setChosen(next);
    const ok = await status.run(() => save.mutateAsync([...next]));
    if (!ok) setChosen(before);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600", marginLeft: 4 }}>
        Share with a group
      </Text>
      {choices.isPending ? (
        <LoadingState />
      ) : groups.length === 0 ? (
        <Text variant="footnote" tone="secondary" style={{ marginLeft: 4 }}>
          No groups yet. Make one on the{" "}
          <Text variant="footnote" tone="tint" onPress={() => router.navigate("/events")}>
            Events tab
          </Text>
          .
        </Text>
      ) : (
        <>
          <Section>
            {groups.map((group, index) => (
              <View key={group.id}>
                {index > 0 ? <Divider inset={spacing.lg} /> : null}
                <SwitchRow
                  label={group.name}
                  value={selected.has(group.id)}
                  disabled={status.saving}
                  onValueChange={(on) => void toggle(group.id, on)}
                />
              </View>
            ))}
          </Section>
          <SaveNote
            note={status.note ?? "Group members with an account see this list on their Following page."}
            error={status.error}
          />
        </>
      )}
    </View>
  );
}
